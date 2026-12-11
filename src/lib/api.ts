export type Role = 'user' | 'admin';
export type EventCategory = 'concert' | 'conference' | 'sports' | 'theatre';
export type BookingStatus = 'confirmed' | 'cancelled';

export interface User { id: string; name: string; email: string; role: Role }
export interface EventItem {
  id: string; event_code: string; name: string; venue: string; category: EventCategory;
  date_time: string; ticket_price: number; seats_available: number;
}
export interface Booking {
  id: string; event: EventItem; tickets: number; total_price: number;
  booking_date: string; status: BookingStatus;
}
export interface PurchaseRecord extends Booking {
  purchaser: Pick<User, 'id' | 'name' | 'email'>;
}
export interface AdminUser extends User { created_at: string; booking_count: number }
export type EventInput = Omit<EventItem, 'id'>;
export interface RegisterInput { name: string; email: string; password: string }
export interface LoginInput { email: string; password: string }
export interface EventFilters {
  keyword: string; category: string; startDate: string; endDate: string;
  minPrice: string; maxPrice: string;
}
interface LoginResponse { token: string; user: User }
export interface RegistrationChallenge { message: string; expires_in: number }

export class ApiError extends Error {
  constructor(message: string, public status = 400) { super(message); this.name = 'ApiError'; }
}

export function createApiClient(token: string | null) {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');

  async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const headers = new Headers(options.headers);
    headers.set('Content-Type', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const response = await fetch(`${baseUrl}${path}`, { ...options, headers });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const message = typeof body?.message === 'string' ? body.message
        : response.status === 401 ? 'Your session has expired. Please sign in again.'
          : 'Something went wrong. Please try again.';
      throw new ApiError(message, response.status);
    }
    return body as T;
  }

  function requireToken(): void {
    if (!token) throw new ApiError('Please sign in to continue.', 401);
  }

  async function listEvents(filters?: EventFilters): Promise<EventItem[]> {
    if (!filters || !Object.values(filters).some(Boolean)) return request('/api/events');
    const params = new URLSearchParams();
    if (filters.keyword) params.set('name', filters.keyword);
    if (filters.category) params.set('category', filters.category);
    if (filters.startDate) params.set('startDate', filters.startDate);
    if (filters.endDate) params.set('endDate', filters.endDate);
    if (filters.minPrice) params.set('minPrice', filters.minPrice);
    if (filters.maxPrice) params.set('maxPrice', filters.maxPrice);
    return request(`/api/events/search?${params}`);
  }
  const login = (input: LoginInput) => request<LoginResponse>('/api/auth/login', { method:'POST', body:JSON.stringify(input) });
  const register = (input: RegisterInput) => request<RegistrationChallenge>('/api/auth/register', { method:'POST', body:JSON.stringify(input) });
  const verifyRegistration = (input: { email:string; otp:string }) => request<LoginResponse>('/api/auth/register/verify', { method:'POST', body:JSON.stringify(input) });
  async function bookEvent(eventId: string, tickets: number): Promise<Booking> {
    requireToken();
    return request(`/api/events/${eventId}/book`, { method:'POST', body:JSON.stringify({ tickets }) });
  }
  async function listBookings(): Promise<Booking[]> { requireToken(); return request('/api/bookings/me'); }
  async function listAllBookings(): Promise<PurchaseRecord[]> {
    requireToken(); return request('/api/admin/bookings');
  }
  async function listAdminUsers(): Promise<AdminUser[]> {
    requireToken(); return request('/api/admin/users');
  }
  async function deleteAdminUser(userId: string): Promise<{ deleted: boolean; removed_bookings: number }> {
    requireToken(); return request(`/api/admin/users/${userId}`, { method:'DELETE' });
  }
  async function cancelBooking(bookingId: string): Promise<Booking> {
    requireToken(); return request(`/api/bookings/${bookingId}/cancel`, { method:'POST' });
  }
  async function createEvent(input: EventInput): Promise<EventItem> {
    requireToken(); return request('/api/events', { method:'POST', body:JSON.stringify(input) });
  }
  async function updateEvent(eventId: string, input: EventInput): Promise<EventItem> {
    requireToken(); return request(`/api/events/${eventId}`, { method:'PUT', body:JSON.stringify(input) });
  }
  async function deleteEvent(eventId: string): Promise<void> {
    requireToken(); await request(`/api/events/${eventId}`, { method:'DELETE' });
  }
  async function addSeats(eventId: string, seats: number): Promise<EventItem> {
    requireToken(); return request(`/api/events/${eventId}/add-seats`, { method:'POST', body:JSON.stringify({ seats }) });
  }
  return { listEvents, login, register, verifyRegistration, bookEvent, listBookings, listAllBookings, listAdminUsers, deleteAdminUser, cancelBooking, createEvent, updateEvent, deleteEvent, addSeats };
}
