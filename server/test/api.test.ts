import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import Database from 'better-sqlite3';

let server: ChildProcess;
let baseUrl: string;
let tempDir: string;
const port = 31_000 + Math.floor(Math.random() * 10_000);

before(async () => {
  tempDir = await mkdtemp(join(tmpdir(), 'eventhub-test-'));
  baseUrl = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ['--import', 'tsx', 'server/src/index.ts'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port), DATABASE_PATH: join(tempDir, 'test.sqlite'), JWT_SECRET: 'test-secret-only', NODE_ENV:'test', SMTP_HOST:'', SMTP_PORT:'', SMTP_USER:'', SMTP_PASS:'', SMTP_FROM:'', ENABLE_DEV_OTP:'true' },
    stdio: 'ignore',
  });
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`API server exited with ${server.exitCode}`);
    try { if ((await fetch(`${baseUrl}/api/health`)).ok) return; } catch { /* Wait for startup. */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('API server did not start in time');
});

after(async () => {
  server?.kill('SIGTERM');
  if (tempDir) await rm(tempDir, { recursive:true, force:true });
});

async function request<T>(path: string, method = 'GET', body?: unknown, token?: string) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'content-type':'application/json', ...(token ? { authorization:`Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body:JSON.stringify(body) }),
  });
  return { status:response.status, body:response.status === 204 ? null as T : await response.json() as T };
}

test('auth, admin access, user deletion, search, seat limits, cancellation and database-backed frontend', async () => {
  const adminLogin = await request<{token:string}>('/api/auth/login','POST',{email:'admin@northstar.test',password:'admin123'});
  assert.equal(adminLogin.status,200);
  const registrationEmail = `member-${Date.now()}@example.test`;
  const registration = await request<{development_otp:string}>('/api/auth/register','POST',{
    name:'Test Member',email:registrationEmail,password:'secret123',
  });
  assert.equal(registration.status,202);
  assert.match(registration.body.development_otp,/^\d{6}$/);
  const pendingLogin = await request('/api/auth/login','POST',{email:registrationEmail,password:'secret123'});
  assert.equal(pendingLogin.status,401);
  const wrongCode = await request('/api/auth/register/verify','POST',{email:'invalid@example.test',otp:'000000'});
  assert.equal(wrongCode.status,400);
  const code = registration.body.development_otp === '000000' ? '000001' : '000000';
  const wrongAttempt = await request('/api/auth/register/verify','POST',{
    email:registrationEmail,otp:code,
  });
  assert.equal(wrongAttempt.status,400);
  const throttledResend = await request('/api/auth/register','POST',{
    name:'Test Member',email:registrationEmail,password:'secret123',
  });
  assert.equal(throttledResend.status,429);
  let lastWrongAttempt = wrongAttempt;
  for (let attempt=0;attempt<4;attempt+=1) {
    lastWrongAttempt = await request('/api/auth/register/verify','POST',{email:registrationEmail,otp:code});
  }
  assert.equal(lastWrongAttempt.status,429);
  const resend = await request<{development_otp:string}>('/api/auth/register','POST',{
    name:'Test Member',email:registrationEmail,password:'secret123',
  });
  assert.equal(resend.status,202);
  const verified = await request<{token:string}>('/api/auth/register/verify','POST',{
    email:registrationEmail,otp:resend.body.development_otp,
  });
  assert.equal(verified.status,201);

  const expiredEmail = `expired-${Date.now()}@example.test`;
  const expiredChallenge = await request('/api/auth/register','POST',{
    name:'Expired Member',email:expiredEmail,password:'secret123',
  });
  assert.equal(expiredChallenge.status,202);
  const testDb = new Database(join(tempDir,'test.sqlite'));
  testDb.prepare('UPDATE registration_otps SET expires_at=? WHERE email=?').run(Date.now()-1,expiredEmail);
  testDb.close();
  const expiredVerification = await request('/api/auth/register/verify','POST',{
    email:expiredEmail,otp:(expiredChallenge.body as {development_otp:string}).development_otp,
  });
  assert.equal(expiredVerification.status,400);

  const eventInput = {
    event_code:`TEST-${Date.now()}`,name:'Testing Gala',venue:'Test Hall',category:'concert',
    date_time:'2099-06-01T19:00:00',ticket_price:37.5,seats_available:3,
  };
  const created = await request<{id:string}>('/api/events','POST',eventInput,adminLogin.body.token);
  assert.equal(created.status,201);
  const upcoming = await request<Array<{id:string}>>('/api/events');
  assert.equal(upcoming.body.length,25);
  assert.ok(upcoming.body.some((event) => event.id === 'event-harbor-lights'));
  const duplicate = await request('/api/events','POST',eventInput,adminLogin.body.token);
  assert.equal(duplicate.status,409);
  const search = await request<Array<{id:string}>>('/api/events/search?name=Testing%20Gala');
  assert.ok(search.body.some((event) => event.id === created.body.id));

  const invalid = await request(`/api/events/${created.body.id}/book`,'POST',{tickets:4},verified.body.token);
  assert.equal(invalid.status,400);
  const booked = await request<{id:string;total_price:number;status:string}>(`/api/events/${created.body.id}/book`,'POST',{tickets:2},verified.body.token);
  assert.equal(booked.status,201);
  assert.equal(booked.body.total_price,75);
  assert.equal(booked.body.status,'confirmed');
  const purchaserList = await request<Array<{purchaser:{email:string};event:{name:string}}>>('/api/admin/bookings','GET',undefined,adminLogin.body.token);
  assert.ok(purchaserList.body.some((purchase) => purchase.purchaser.email === registrationEmail && purchase.event.name === 'Testing Gala'));
  const deniedPurchaserList = await request('/api/admin/bookings','GET',undefined,verified.body.token);
  assert.equal(deniedPurchaserList.status,403);
  const wrongOwner = await request(`/api/bookings/${booked.body.id}/cancel`,'POST',{},adminLogin.body.token);
  assert.equal(wrongOwner.status,403);
  const cancelled = await request<{status:string}>(`/api/bookings/${booked.body.id}/cancel`,'POST',{},verified.body.token);
  assert.equal(cancelled.body.status,'cancelled');
  const duplicateCancel = await request(`/api/bookings/${booked.body.id}/cancel`,'POST',{},verified.body.token);
  assert.equal(duplicateCancel.status,400);
  const beforeDelete = await request<Array<{id:string;role:string;booking_count:number}>>('/api/admin/users','GET',undefined,adminLogin.body.token);
  const member = beforeDelete.body.find((item) => item.role === 'user' && item.booking_count === 1);
  const adminAccount = beforeDelete.body.find((item) => item.role === 'admin');
  assert.ok(member);
  assert.ok(adminAccount);
  const deniedUserList = await request('/api/admin/users','GET',undefined,verified.body.token);
  assert.equal(deniedUserList.status,403);
  const protectedAdminDelete = await request(`/api/admin/users/${adminAccount.id}`,'DELETE',undefined,adminLogin.body.token);
  assert.equal(protectedAdminDelete.status,403);
  const secondBooking = await request<{id:string}>(`/api/events/${created.body.id}/book`,'POST',{tickets:2},verified.body.token);
  assert.equal(secondBooking.status,201);
  const deleteResponse = await request<{deleted:boolean;removed_bookings:number}>(`/api/admin/users/${member.id}`,'DELETE',undefined,adminLogin.body.token);
  assert.equal(deleteResponse.status,200);
  assert.deepEqual(deleteResponse.body,{deleted:true,removed_bookings:2});
  const staleSession = await request('/api/bookings/me','GET',undefined,verified.body.token);
  assert.equal(staleSession.status,401);
  const afterDelete = await request<Array<{id:string}>>('/api/admin/users','GET',undefined,adminLogin.body.token);
  assert.ok(afterDelete.status === 200 && !afterDelete.body.some((item) => item.id === member.id));
  const events = await request<Array<{id:string;seats_available:number}>>('/api/events/search?name=Testing%20Gala');
  assert.equal(events.body.find((event) => event.id === created.body.id)?.seats_available,3);

  const [appSource, apiSource] = await Promise.all([
    readFile('src/App.tsx','utf8'),readFile('src/lib/api.ts','utf8'),
  ]);
  assert.doesNotMatch(`${appSource}\n${apiSource}`, /localStorage|sessionStorage/);
});
