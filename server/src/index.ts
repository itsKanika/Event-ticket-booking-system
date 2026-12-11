import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z, ZodError } from 'zod';

const here = dirname(fileURLToPath(import.meta.url));
const dbPath = resolve(process.env.DATABASE_PATH || 'data/eventhub.sqlite');
mkdirSync(dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(readFileSync(resolve(here, '../sql/schema.sql'), 'utf8'));
db.prepare('DELETE FROM registration_otps WHERE expires_at <= ?').run(Date.now());

const app = express();
const port = Number(process.env.PORT || 3000);
const production = process.env.NODE_ENV === 'production';
const secret = process.env.JWT_SECRET || (!production ? 'development-only-change-this-secret' : '');
const mailConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_PORT && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.SMTP_FROM);
const devOtpEnabled = process.env.ENABLE_DEV_OTP === 'true' && !production;
if (production && secret.length < 32) throw new Error('Set JWT_SECRET to a random value with at least 32 characters.');
if (production && !mailConfigured) throw new Error('Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM before starting in production.');
if (production && !process.env.CLIENT_ORIGIN) throw new Error('Set CLIENT_ORIGIN to the public frontend origin before starting in production.');
const smtpPort = Number(process.env.SMTP_PORT || 587);
if (mailConfigured && (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535)) throw new Error('SMTP_PORT must be a valid port number.');
const mailTransporter = mailConfigured ? nodemailer.createTransport({
  host:process.env.SMTP_HOST, port:smtpPort, secure:smtpPort === 465,
  auth:{ user:process.env.SMTP_USER, pass:process.env.SMTP_PASS },
}) : null;
const otpExpiryMs = 10 * 60 * 1000;
const otpResendMs = 60 * 1000;
const otpMaxAttempts = 5;
if (!production && !db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
  const seed = db.prepare('INSERT INTO users(id,name,email,password_hash,role) VALUES(?,?,?,?,?)');
  seed.run('admin-demo','Alex Rivera','admin@northstar.test',bcrypt.hashSync('admin123',12),'admin');
  seed.run('user-demo','Maya Chen','demo@northstar.test',bcrypt.hashSync('demo123',12),'user');
}
if (!db.prepare('SELECT 1 FROM events LIMIT 1').get()) {
  const seed = db.prepare('INSERT INTO events(id,event_code,name,venue,category,date_time,ticket_price,seats_available) VALUES(?,?,?,?,?,?,?,?)');
  [
    ['event-aurora','AUR-2612','Neon Garden Live','The Glasshouse, Brooklyn','concert','2026-12-18T20:00:00',68,140],
    ['event-summit','SUM-2701','Make & Meet: Future Night','Pier 17, New York','conference','2027-01-08T09:30:00',145,48],
    ['event-court','CRT-2701','Brooklyn Hoops Night','Barclays Center','sports','2027-01-22T19:00:00',92,0],
    ['event-lumen','LUM-2702','Afterglow: A Modern Play','St. Ann’s Warehouse','theatre','2027-02-05T19:30:00',54,76],
  ].forEach((event) => seed.run(...event));
}
const extraEvents = db.prepare(`INSERT OR IGNORE INTO events
  (id,event_code,name,venue,category,date_time,ticket_price,seats_available) VALUES(?,?,?,?,?,?,?,?)`);
[
  ['event-lunar-lights','LNL-2701','Lunar Lights Festival','Brooklyn Mirage, Brooklyn','concert','2027-01-28T19:00:00',1299,350],
  ['event-design-summit','DSN-2702','Design Systems Summit NYC','Javits Center, New York','conference','2027-02-03T09:30:00',3499,120],
  ['event-rangers-devils','RVD-2702','Rangers vs Devils','Madison Square Garden, New York','sports','2027-02-10T19:30:00',2999,80],
  ['event-glass-menagerie','GLM-2702','The Glass Menagerie','St. Ann’s Warehouse, Brooklyn','theatre','2027-02-16T19:00:00',1599,100],
  ['event-indie-voices','IDV-2702','Indie Voices Showcase','Music Hall of Williamsburg, Brooklyn','concert','2027-02-25T20:00:00',899,220],
  ['event-product-builders','PBC-2703','Product Builders Conference','New York Hilton Midtown','conference','2027-03-04T10:00:00',4999,160],
  ['event-knicks-nets','KNT-2703','Knicks at Nets','Barclays Center, Brooklyn','sports','2027-03-12T19:00:00',2499,95],
  ['event-midnight-manhattan','MMH-2703','Midnight in Manhattan','Theatre Row, New York','theatre','2027-03-18T20:00:00',1299,70],
  ['event-spring-jazz','SJZ-2704','Spring Jazz on the Pier','Pier 17, New York','concert','2027-04-02T19:00:00',1799,180],
  ['event-ai-good-forum','AGF-2704','AI for Good Forum','Convene, New York','conference','2027-04-15T09:00:00',2999,200],
  ['event-cyclones-opener','BCO-2704','Brooklyn Cyclones Opening Game','Maimonides Park, Brooklyn','sports','2027-04-20T18:00:00',799,400],
  ['event-secret-garden','SGD-2704','The Secret Garden','New Victory Theater, New York','theatre','2027-04-28T14:00:00',1199,90],
  ['event-rooftop-summer','RKS-2705','Rooftop Summer Kickoff','Elsewhere Rooftop, Brooklyn','concert','2027-05-15T20:00:00',1599,260],
  ['event-creative-commerce','CCE-2705','Creative Commerce Expo','Pier 36, New York','conference','2027-05-22T09:00:00',3999,140],
  ['event-marathon-warmup','MWR-2706','NYC Marathon Warmup Run','Central Park, New York','sports','2027-06-06T08:00:00',499,500],
  ['event-last-train','LTN-2706','The Last Train Home','The Public Theater, New York','theatre','2027-06-19T19:30:00',1499,75],
  ['event-harbor-lights','HLF-2707','Harbor Lights Music Fest','Governors Island, New York','concert','2027-07-10T16:00:00',2299,500],
  ['event-future-work','FOW-2707','Future of Work NYC','Spring Studios, New York','conference','2027-07-16T09:00:00',3599,180],
  ['event-streetball-finals','BSF-2708','Brooklyn Streetball Finals','Brooklyn Bridge Park','sports','2027-08-08T15:00:00',999,250],
  ['event-shakespeare-park','SIP-2708','Shakespeare in the Park','Delacorte Theater, New York','theatre','2027-08-21T19:30:00',699,200],
].forEach((event) => extraEvents.run(...event));
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173,http://localhost:5174').split(',').map((value) => value.trim()).filter(Boolean);
app.use(cors({ origin: (origin, callback) => callback(null, !origin || allowedOrigins.includes(origin)) }));
app.use(express.json({ limit: '32kb' }));

type User = { id: string; name: string; email: string; role: 'user' | 'admin' };
type AuthRequest = Request & { user?: User };
type EventRow = { id:string; event_code:string; name:string; venue:string; category:string; date_time:string; ticket_price:number; seats_available:number };
type BookingRow = EventRow & { event_id:string; user_id:string; tickets:number; total_price:number; booking_date:string; status:'confirmed'|'cancelled' };
type PurchaseRow = BookingRow & { purchaser_name:string; purchaser_email:string };
const asyncRoute = (fn: (req: AuthRequest, res: Response) => unknown) =>
  (req: AuthRequest, res: Response, next: NextFunction) => Promise.resolve(fn(req, res)).catch(next);
const eventInput = z.object({
  event_code: z.string().trim().min(2).max(32), name: z.string().trim().min(2).max(160),
  venue: z.string().trim().min(2).max(160), category: z.enum(['concert','conference','sports','theatre']),
  date_time: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d/)),
  ticket_price: z.number().finite().min(0), seats_available: z.number().int().min(0),
});
const id = (prefix: string) => `${prefix}-${randomUUID()}`;
const userView = ({ id, name, email, role }: User) => ({ id, name, email, role });
const issueToken = (user: User) => jwt.sign(userView(user), secret, { expiresIn: '7d' });

function auth(req: AuthRequest, res: Response, next: NextFunction) {
  const token = req.header('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ message: 'Please sign in to continue.' });
  try {
    req.user = jwt.verify(token, secret) as User;
    if (!db.prepare('SELECT 1 FROM users WHERE id=?').get(req.user.id)) return res.status(401).json({ message:'This account is no longer available. Please sign in again.' });
    next();
  }
  catch { return res.status(401).json({ message: 'Your session has expired. Please sign in again.' }); }
}
const admin = (req: AuthRequest, res: Response, next: NextFunction) => {
  if (req.user?.role !== 'admin') return res.status(403).json({ message: 'Admin access is required.' });
  next();
};
const eventSelect = `SELECT id,event_code,name,venue,category,date_time,ticket_price,seats_available FROM events`;
const eventById = db.prepare(`${eventSelect} WHERE id = ?`);
const bookingSelect = `SELECT b.id,b.user_id,b.tickets,b.total_price,b.booking_date,b.status,
 e.id AS event_id,e.event_code,e.name,e.venue,e.category,e.date_time,e.ticket_price,e.seats_available
 FROM bookings b JOIN events e ON e.id=b.event_id`;
const bookingView = (row: BookingRow) => ({ id: row.id, tickets: row.tickets, total_price: row.total_price,
  booking_date: row.booking_date, status: row.status, event: { id: row.event_id, event_code: row.event_code,
  name: row.name, venue: row.venue, category: row.category, date_time: row.date_time,
  ticket_price: row.ticket_price, seats_available: row.seats_available } });

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.post('/api/auth/register', asyncRoute(async (req, res) => {
  const input = z.object({ name: z.string().trim().min(2).max(100), email: z.string().trim().email().max(254), password: z.string().min(6).max(100) }).parse(req.body);
  const email = input.email.toLowerCase();
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) return res.status(409).json({ message: 'An account with this email already exists.' });
  const now = Date.now();
  db.prepare('DELETE FROM registration_otps WHERE expires_at <= ?').run(now);
  const existing = db.prepare('SELECT last_sent_at FROM registration_otps WHERE email=?').get(email) as { last_sent_at:number } | undefined;
  if (existing && now - existing.last_sent_at < otpResendMs) return res.status(429).json({ message: 'Please wait before requesting another verification code.' });
  if (!mailConfigured && !devOtpEnabled) {
    return res.status(503).json({ message: 'Email verification is not configured. Contact the administrator.' });
  }
  const otp = String(randomInt(100000, 1000000));
  const passwordHash = await bcrypt.hash(input.password, 12);
  const otpHash = createHmac('sha256', secret).update(`${email}:${otp}`).digest('hex');
  db.prepare(`INSERT INTO registration_otps(email,name,password_hash,otp_hash,attempts,created_at,last_sent_at,expires_at)
    VALUES(?,?,?,?,0,?,?,?) ON CONFLICT(email) DO UPDATE SET name=excluded.name,password_hash=excluded.password_hash,
    otp_hash=excluded.otp_hash,attempts=0,created_at=excluded.created_at,last_sent_at=excluded.last_sent_at,expires_at=excluded.expires_at`)
    .run(email,input.name,passwordHash,otpHash,now,now,now+otpExpiryMs);
  if (mailTransporter) {
    try {
      await mailTransporter.sendMail({
        from:process.env.SMTP_FROM!,
        to:email, subject:'Verify your EventHub account',
        text:`Your EventHub verification code is ${otp}. It expires in 10 minutes. If you did not request this, ignore this email.`,
      });
    } catch (error) {
      db.prepare('DELETE FROM registration_otps WHERE email=?').run(email);
      throw Object.assign(new Error('We could not send the verification email. Check the mail server settings and try again.'), { status:502, cause:error });
    }
    return res.status(202).json({ message:'Verification code sent. Check your email.', expires_in:600 });
  }
  res.status(202).json({ message:'Verification code created for explicitly enabled local testing.', expires_in:600, development_otp:otp });
}));
app.post('/api/auth/register/verify', asyncRoute(async (req, res) => {
  const input = z.object({ email:z.string().trim().email().max(254), otp:z.string().regex(/^\d{6}$/) }).parse(req.body);
  const email = input.email.toLowerCase();
  const challenge = db.prepare('SELECT * FROM registration_otps WHERE email=?').get(email) as {
    email:string; name:string; password_hash:string; otp_hash:string; attempts:number; expires_at:number;
  } | undefined;
  if (!challenge) return res.status(400).json({ message:'No active verification code was found. Request a new code.' });
  if (challenge.expires_at <= Date.now()) {
    db.prepare('DELETE FROM registration_otps WHERE email=?').run(email);
    return res.status(400).json({ message:'That verification code has expired. Request a new code.' });
  }
  if (challenge.attempts >= otpMaxAttempts) {
    db.prepare('DELETE FROM registration_otps WHERE email=?').run(email);
    return res.status(429).json({ message:'Too many incorrect attempts. Request a new code.' });
  }
  const submittedHash = createHmac('sha256', secret).update(`${email}:${input.otp}`).digest('hex');
  const matches = timingSafeEqual(Buffer.from(submittedHash,'hex'),Buffer.from(challenge.otp_hash,'hex'));
  if (!matches) {
    const attempts = challenge.attempts + 1;
    db.prepare('UPDATE registration_otps SET attempts=? WHERE email=?').run(attempts,email);
    if (attempts >= otpMaxAttempts) db.prepare('DELETE FROM registration_otps WHERE email=?').run(email);
    return res.status(attempts >= otpMaxAttempts ? 429 : 400).json({ message:attempts >= otpMaxAttempts ? 'Too many incorrect attempts. Request a new code.' : 'That verification code is incorrect.' });
  }
  const user: User = { id:id('user'), name:challenge.name, email, role:'user' };
  const createAccount = db.transaction(() => {
    db.prepare('INSERT INTO users(id,name,email,password_hash,role) VALUES(?,?,?,?,?)').run(user.id,user.name,user.email,challenge.password_hash,user.role);
    db.prepare('DELETE FROM registration_otps WHERE email=?').run(email);
  });
  try { createAccount(); }
  catch (error: unknown) { if (error instanceof Error && 'code' in error && error.code === 'SQLITE_CONSTRAINT_UNIQUE') return res.status(409).json({ message:'An account with this email already exists.' }); throw error; }
  res.status(201).json({ token:issueToken(user), user:userView(user) });
}));
app.post('/api/auth/login', asyncRoute(async (req, res) => {
  const input = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
  const record = db.prepare('SELECT * FROM users WHERE email=?').get(input.email.toLowerCase()) as { id:string; name:string; email:string; role:'user'|'admin'; password_hash:string } | undefined;
  if (!record || !(await bcrypt.compare(input.password, record.password_hash))) return res.status(401).json({ message: 'That email and password combination was not found.' });
  const user: User = { id: record.id, name: record.name, email: record.email, role: record.role };
  res.json({ token: issueToken(user), user: userView(user) });
}));

app.get('/api/events', (_req, res) => res.json(db.prepare(`${eventSelect} WHERE date_time > ? ORDER BY date_time`).all(new Date().toISOString())));
app.get('/api/events/search', (req, res) => {
  const q = z.object({ name:z.string().optional(), venue:z.string().optional(), category:z.enum(['concert','conference','sports','theatre']).optional(), startDate:z.string().optional(), endDate:z.string().optional(), minPrice:z.coerce.number().min(0).optional(), maxPrice:z.coerce.number().min(0).optional() }).parse(req.query);
  const clauses = ['date_time > ?']; const values: unknown[] = [new Date().toISOString()];
  if (q.name) { clauses.push('(name LIKE ? COLLATE NOCASE OR venue LIKE ? COLLATE NOCASE)'); values.push(`%${q.name}%`,`%${q.name}%`); }
  if (q.venue) { clauses.push('venue LIKE ? COLLATE NOCASE'); values.push(`%${q.venue}%`); }
  if (q.category) { clauses.push('category=?'); values.push(q.category); }
  if (q.startDate) { clauses.push('date_time >= ?'); values.push(`${q.startDate}T00:00:00`); }
  if (q.endDate) { clauses.push('date_time <= ?'); values.push(`${q.endDate}T23:59:59`); }
  if (q.minPrice !== undefined) { clauses.push('ticket_price >= ?'); values.push(q.minPrice); }
  if (q.maxPrice !== undefined) { clauses.push('ticket_price <= ?'); values.push(q.maxPrice); }
  res.json(db.prepare(`${eventSelect} WHERE ${clauses.join(' AND ')} ORDER BY date_time`).all(...values));
});
app.post('/api/events', auth, admin, (req, res) => {
  const input = eventInput.parse(req.body); const eventId = id('event');
  db.prepare('INSERT INTO events(id,event_code,name,venue,category,date_time,ticket_price,seats_available) VALUES(?,?,?,?,?,?,?,?)').run(eventId,input.event_code,input.name,input.venue,input.category,input.date_time,input.ticket_price,input.seats_available);
  res.status(201).json(eventById.get(eventId));
});
app.put('/api/events/:id', auth, admin, (req, res) => {
  const input = eventInput.parse(req.body);
  if (!eventById.get(req.params.id)) return res.status(404).json({ message: 'This event could not be found.' });
  db.prepare('UPDATE events SET event_code=?,name=?,venue=?,category=?,date_time=?,ticket_price=?,seats_available=? WHERE id=?').run(input.event_code,input.name,input.venue,input.category,input.date_time,input.ticket_price,input.seats_available,req.params.id);
  res.json(eventById.get(req.params.id));
});
app.delete('/api/events/:id', auth, admin, (req, res) => {
  const result = db.prepare('DELETE FROM events WHERE id=?').run(req.params.id);
  if (!result.changes) return res.status(404).json({ message: 'This event could not be found.' });
  res.status(204).end();
});
app.post('/api/events/:id/add-seats', auth, admin, (req, res) => {
  const { seats } = z.object({ seats: z.number().int().min(1) }).parse(req.body);
  const result = db.prepare('UPDATE events SET seats_available=seats_available+? WHERE id=?').run(seats,req.params.id);
  if (!result.changes) return res.status(404).json({ message: 'This event could not be found.' });
  res.json(eventById.get(req.params.id));
});
const bookTransaction = db.transaction((eventId: string, userId: string, tickets: number) => {
  const event = eventById.get(eventId) as EventRow | undefined;
  if (!event) throw Object.assign(new Error('This event could not be found.'), { status:404 });
  if (new Date(event.date_time) <= new Date()) throw Object.assign(new Error('This event has already started.'), { status:400 });
  const changed = db.prepare('UPDATE events SET seats_available=seats_available-? WHERE id=? AND seats_available>=?').run(tickets,eventId,tickets);
  if (!changed.changes) throw Object.assign(new Error(`Only ${event.seats_available} seats are still available.`), { status:400 });
  const bookingId = id('booking');
  db.prepare('INSERT INTO bookings(id,user_id,event_id,tickets,total_price) VALUES(?,?,?,?,?)').run(bookingId,userId,eventId,tickets,event.ticket_price*tickets);
  return bookingView(db.prepare(`${bookingSelect} WHERE b.id=?`).get(bookingId));
});
app.post('/api/events/:id/book', auth, (req, res) => {
  const { tickets } = z.object({ tickets:z.number().int().min(1) }).parse(req.body);
  res.status(201).json(bookTransaction(req.params.id,req.user!.id,tickets));
});
app.get('/api/admin/bookings', auth, admin, (_req, res) => {
  const rows = db.prepare(`SELECT b.id,b.user_id,b.tickets,b.total_price,b.booking_date,b.status,
    u.name AS purchaser_name,u.email AS purchaser_email,
    e.id AS event_id,e.event_code,e.name,e.venue,e.category,e.date_time,e.ticket_price,e.seats_available
    FROM bookings b JOIN users u ON u.id=b.user_id JOIN events e ON e.id=b.event_id
    ORDER BY b.booking_date DESC`).all() as PurchaseRow[];
  res.json(rows.map((row) => ({ ...bookingView(row), purchaser:{ id:row.user_id, name:row.purchaser_name, email:row.purchaser_email } })));
});
app.get('/api/admin/users', auth, admin, (_req, res) => {
  const users = db.prepare(`SELECT u.id,u.name,u.email,u.role,u.created_at,COUNT(b.id) AS booking_count
    FROM users u LEFT JOIN bookings b ON b.user_id=u.id
    GROUP BY u.id ORDER BY u.created_at DESC`).all();
  res.json(users);
});
const deleteUserTransaction = db.transaction((userId: string, currentAdminId: string) => {
  const target = db.prepare('SELECT id,email,role FROM users WHERE id=?').get(userId) as { id:string; email:string; role:string } | undefined;
  if (!target) throw Object.assign(new Error('This user could not be found.'), { status:404 });
  if (target.role === 'admin') throw Object.assign(new Error('Admin accounts cannot be deleted from this screen.'), { status:403 });
  if (target.id === currentAdminId) throw Object.assign(new Error('You cannot delete your own admin account.'), { status:400 });
  const bookings = db.prepare("SELECT event_id,SUM(tickets) AS tickets FROM bookings WHERE user_id=? AND status='confirmed' GROUP BY event_id").all(userId) as Array<{ event_id:string; tickets:number }>;
  for (const booking of bookings) db.prepare('UPDATE events SET seats_available=seats_available+? WHERE id=?').run(booking.tickets,booking.event_id);
  const removedBookings = (db.prepare('SELECT COUNT(*) AS count FROM bookings WHERE user_id=?').get(userId) as { count:number }).count;
  db.prepare('DELETE FROM bookings WHERE user_id=?').run(userId);
  db.prepare('DELETE FROM registration_otps WHERE email=?').run(target.email);
  db.prepare('DELETE FROM users WHERE id=?').run(userId);
  return removedBookings;
});
app.delete('/api/admin/users/:id', auth, admin, (req, res) => {
  const removedBookings = deleteUserTransaction(req.params.id,req.user!.id);
  res.json({ deleted:true, removed_bookings:removedBookings });
});
app.get('/api/bookings/me', auth, (req, res) => res.json((db.prepare(`${bookingSelect} WHERE b.user_id=? ORDER BY b.booking_date DESC`).all(req.user!.id) as BookingRow[]).map(bookingView)));
const cancelTransaction = db.transaction((bookingId: string, userId: string) => {
  const row = db.prepare(`${bookingSelect} WHERE b.id=?`).get(bookingId) as BookingRow | undefined;
  if (!row) throw Object.assign(new Error('This booking could not be found.'), { status:404 });
  if (row.user_id && row.user_id !== userId) throw Object.assign(new Error('You can only cancel your own bookings.'), { status:403 });
  if (row.status === 'cancelled') throw Object.assign(new Error('This booking has already been cancelled.'), { status:400 });
  if (new Date(row.date_time) <= new Date()) throw Object.assign(new Error('Started events cannot be cancelled.'), { status:400 });
  db.prepare("UPDATE bookings SET status='cancelled' WHERE id=?").run(bookingId);
  db.prepare('UPDATE events SET seats_available=seats_available+? WHERE id=?').run(row.tickets,row.event_id);
  return bookingView(db.prepare(`${bookingSelect} WHERE b.id=?`).get(bookingId));
});
app.post('/api/bookings/:id/cancel', auth, (req, res) => {
  const owner = db.prepare('SELECT user_id FROM bookings WHERE id=?').get(req.params.id) as { user_id:string } | undefined;
  if (!owner) return res.status(404).json({ message: 'This booking could not be found.' });
  if (owner.user_id !== req.user!.id) return res.status(403).json({ message: 'You can only cancel your own bookings.' });
  res.json(cancelTransaction(req.params.id,req.user!.id));
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  void _next;
  const err = error instanceof Error ? error as Error & { code?:string; status?:number } : new Error('Internal server error.');
  if (err instanceof ZodError) return res.status(400).json({ message: err.issues[0]?.message || 'Invalid request.' });
  if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') return res.status(409).json({ message: 'Event code must be unique.' });
  if (err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') return res.status(409).json({ message: 'Events with bookings cannot be deleted.' });
  res.status(err.status || 500).json({ message: err.status ? err.message : 'Internal server error.' });
});
async function start(): Promise<void> {
  if (mailTransporter) await mailTransporter.verify();
  const server = app.listen(port, () => console.log(`EventHub API listening on port ${port}`));
  server.ref();
}
void start().catch((error: unknown) => {
  console.error('EventHub startup failed:', error instanceof Error ? error.message : 'Unknown startup error.');
  process.exitCode = 1;
});
