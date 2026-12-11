import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  Edit3,
  Eye,
  EyeOff,
  Filter,
  LockKeyhole,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  Settings2,
  Sparkles,
  Ticket,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Booking,
  AdminUser,
  EventCategory,
  EventFilters,
  EventInput,
  EventItem,
  PurchaseRecord,
  User,
  createApiClient,
} from '@/lib/api';

type Page = 'events' | 'bookings' | 'admin';
type AuthMode = 'login' | 'register';
type Toast = { message: string; tone: 'success' | 'error' };

type EventFormState = {
  event_code: string;
  name: string;
  venue: string;
  category: EventCategory;
  date_time: string;
  ticket_price: string;
  seats_available: string;
};

const emptyFilters: EventFilters = {
  keyword: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: '',
};

const emptyEventForm: EventFormState = {
  event_code: '',
  name: '',
  venue: '',
  category: 'concert',
  date_time: '2026-12-24T19:00',
  ticket_price: '65',
  seats_available: '100',
};

const categoryStyles: Record<EventCategory, { label: string; color: string; icon: string }> = {
  concert: { label: 'Concert', color: 'bg-[#3a204d] text-fuchsia-200 ring-[#b084ff]/40', icon: 'bg-[#9b6cff] text-white' },
  conference: { label: 'Workshop', color: 'bg-[#163650] text-sky-200 ring-sky-300/40', icon: 'bg-[#42a5d8] text-white' },
  sports: { label: 'Sports', color: 'bg-[#143b32] text-emerald-200 ring-emerald-300/40', icon: 'bg-[#38b894] text-white' },
  theatre: { label: 'Theatre', color: 'bg-[#48243e] text-rose-200 ring-rose-300/40', icon: 'bg-[#df6c99] text-white' },
};

const eventImages: Record<EventCategory, string> = {
  concert: 'https://images.pexels.com/photos/7192878/pexels-photo-7192878.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  conference: 'https://images.pexels.com/photos/4385446/pexels-photo-4385446.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  sports: 'https://images.pexels.com/photos/31671203/pexels-photo-31671203.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  theatre: 'https://images.pexels.com/photos/5182979/pexels-photo-5182979.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
};

const heroImage = '/Kawaii_Event_Ticket_Booking_App.png';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const dateFormatter = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
const timeFormatter = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });

function formatDate(value: string): string {
  return dateFormatter.format(new Date(value));
}

function formatTime(value: string): string {
  return timeFormatter.format(new Date(value));
}

function getEventStatus(event: EventItem): 'upcoming' | 'sold-out' | 'started' {
  if (new Date(event.date_time) <= new Date()) return 'started';
  if (event.seats_available <= 0) return 'sold-out';
  return 'upcoming';
}

function getInitials(name: string): string {
  return name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase();
}

function App() {
  const [page, setPage] = useState<Page>('events');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [adminPurchases, setAdminPurchases] = useState<PurchaseRecord[]>([]);
  const [adminPurchasesLoading, setAdminPurchasesLoading] = useState(false);
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);
  const [adminUsersLoading, setAdminUsersLoading] = useState(false);
  const [filters, setFilters] = useState<EventFilters>(emptyFilters);
  const [isLoading, setIsLoading] = useState(true);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [bookingEvent, setBookingEvent] = useState<EventItem | null>(null);
  const [bookingTickets, setBookingTickets] = useState(1);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' });
  const [registrationStep, setRegistrationStep] = useState(false);
  const [registrationOtp, setRegistrationOtp] = useState('');
  const [toast, setToast] = useState<Toast | null>(null);
  const [eventFormOpen, setEventFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [eventForm, setEventForm] = useState<EventFormState>(emptyEventForm);
  const [eventFormError, setEventFormError] = useState('');
  const [eventFormLoading, setEventFormLoading] = useState(false);
  const [seatEvent, setSeatEvent] = useState<EventItem | null>(null);
  const [seatCount, setSeatCount] = useState('25');
  const [seatLoading, setSeatLoading] = useState(false);
  const [cancelLoading, setCancelLoading] = useState<string | null>(null);

  const api = useMemo(() => createApiClient(token), [token]);
  const visibleEvents = events;

  function showToast(message: string, tone: Toast['tone'] = 'success'): void {
    setToast({ message, tone });
    window.setTimeout(() => setToast(null), 3600);
  }

  async function loadEvents(): Promise<void> {
    setIsLoading(true);
    try {
      const nextEvents = await api.listEvents(filters);
      setEvents(nextEvents);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to load events.', 'error');
    } finally {
      setIsLoading(false);
    }
  }

  async function loadBookings(): Promise<void> {
    if (!user) {
      setBookings([]);
      return;
    }

    try {
      setBookings(await api.listBookings());
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to load bookings.', 'error');
    }
  }

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    void api.listEvents(filters).then((nextEvents) => {
      if (active) setEvents(nextEvents);
    }).catch((error: unknown) => {
      if (active) showToast(error instanceof Error ? error.message : 'Unable to load events.', 'error');
    }).finally(() => {
      if (active) setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [api, filters]);

  useEffect(() => {
    if (!page || page !== 'bookings' || !user) {
      setBookings([]);
      return;
    }
    void api.listBookings().then(setBookings).catch((error: unknown) => {
      showToast(error instanceof Error ? error.message : 'Unable to load bookings.', 'error');
    });
  }, [page, api, user]);

  useEffect(() => {
    if (page !== 'admin' || user?.role !== 'admin') {
      setAdminUsers([]);
      return;
    }
    let active = true;
    setAdminUsersLoading(true);
    void api.listAdminUsers().then((items) => {
      if (active) setAdminUsers(items);
    }).catch((error: unknown) => {
      if (active) showToast(error instanceof Error ? error.message : 'Unable to load users.', 'error');
    }).finally(() => {
      if (active) setAdminUsersLoading(false);
    });
    return () => { active = false; };
  }, [page, api, user]);

  useEffect(() => {
    if (page !== 'admin' || user?.role !== 'admin') {
      setAdminPurchases([]);
      return;
    }
    let active = true;
    setAdminPurchasesLoading(true);
    void api.listAllBookings().then((items) => {
      if (active) setAdminPurchases(items);
    }).catch((error: unknown) => {
      if (active) showToast(error instanceof Error ? error.message : 'Unable to load purchases.', 'error');
    }).finally(() => {
      if (active) setAdminPurchasesLoading(false);
    });
    return () => { active = false; };
  }, [page, api, user]);

  function setPageAndClose(nextPage: Page): void {
    setPage(nextPage);
    setMobileMenuOpen(false);
  }

  function openAuth(mode: AuthMode): void {
    setAuthMode(mode);
    setRegistrationStep(false);
    setRegistrationOtp('');
    setAuthError('');
    setAuthOpen(true);
  }

  function signOut(): void {
    setUser(null);
    setToken(null);
    setPage('events');
    showToast('You have been signed out.');
  }

  async function handleAuthSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setAuthError('');
    if (authMode === 'register' && !registrationStep && authForm.name.trim().length < 2) {
      setAuthError('Please enter your full name.');
      return;
    }
    if (!authForm.email.includes('@')) {
      setAuthError('Enter a valid email address.');
      return;
    }
    if (authMode === 'login' && authForm.password.length < 6) {
      setAuthError('Your password must be at least 6 characters.');
      return;
    }
    if (authMode === 'register' && !registrationStep && authForm.password.length < 6) {
      setAuthError('Your password must be at least 6 characters.');
      return;
    }
    if (authMode === 'register' && registrationStep && !/^\d{6}$/.test(registrationOtp)) {
      setAuthError('Enter the six-digit verification code.');
      return;
    }

    setAuthLoading(true);
    try {
      if (authMode === 'register' && !registrationStep) {
        const challenge = await api.register({ name: authForm.name, email: authForm.email, password: authForm.password });
        setRegistrationStep(true);
        showToast(challenge.message);
        return;
      }
      const response = authMode === 'login'
        ? await api.login({ email: authForm.email, password: authForm.password })
        : await api.verifyRegistration({ email: authForm.email, otp: registrationOtp });
      setUser(response.user);
      setToken(response.token);
      setAuthOpen(false);
      setRegistrationStep(false);
      setRegistrationOtp('');
      setAuthForm({ name: '', email: '', password: '' });
      showToast(authMode === 'login' ? `Welcome back, ${response.user.name.split(' ')[0]}.` : 'Your account is ready. Welcome to EventHub.');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Unable to complete that request.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleResendOtp(): Promise<void> {
    setAuthError('');
    setAuthLoading(true);
    try {
      const challenge = await api.register(authForm);
      showToast(challenge.message);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Unable to resend the code.');
    } finally {
      setAuthLoading(false);
    }
  }

  function handleBookClick(event: EventItem): void {
    if (!user) {
      openAuth('login');
      return;
    }
    setBookingEvent(event);
    setBookingTickets(1);
  }

  async function handleBookingSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!bookingEvent) return;
    setBookingLoading(true);
    try {
      await api.bookEvent(bookingEvent.id, bookingTickets);
      await loadEvents();
      setBookingEvent(null);
      showToast(`${bookingTickets} ${bookingTickets === 1 ? 'ticket' : 'tickets'} reserved. See you there.`);
      if (page === 'bookings') await loadBookings();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to complete booking.', 'error');
    } finally {
      setBookingLoading(false);
    }
  }

  async function handleCancelBooking(booking: Booking): Promise<void> {
    setCancelLoading(booking.id);
    try {
      await api.cancelBooking(booking.id);
      await Promise.all([loadBookings(), loadEvents()]);
      showToast('Booking cancelled. Your seats are available again.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to cancel booking.', 'error');
    } finally {
      setCancelLoading(null);
    }
  }

  function openCreateEvent(): void {
    setEditingEvent(null);
    setEventForm(emptyEventForm);
    setEventFormError('');
    setEventFormOpen(true);
  }

  function openEditEvent(event: EventItem): void {
    setEditingEvent(event);
    setEventForm({
      event_code: event.event_code,
      name: event.name,
      venue: event.venue,
      category: event.category,
      date_time: event.date_time.slice(0, 16),
      ticket_price: String(event.ticket_price),
      seats_available: String(event.seats_available),
    });
    setEventFormError('');
    setEventFormOpen(true);
  }

  function toEventInput(): EventInput {
    return {
      event_code: eventForm.event_code.trim().toUpperCase(),
      name: eventForm.name.trim(),
      venue: eventForm.venue.trim(),
      category: eventForm.category,
      date_time: eventForm.date_time,
      ticket_price: Number(eventForm.ticket_price),
      seats_available: Number(eventForm.seats_available),
    };
  }

  async function handleEventSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const input = toEventInput();
    if (!input.event_code || !input.name || !input.venue || !input.date_time) {
      setEventFormError('Complete every event detail before saving.');
      return;
    }
    if (!Number.isFinite(input.ticket_price) || input.ticket_price < 0 || !Number.isInteger(input.seats_available) || input.seats_available < 0) {
      setEventFormError('Ticket price and seats must be valid non-negative numbers.');
      return;
    }

    setEventFormLoading(true);
    try {
      if (editingEvent) await api.updateEvent(editingEvent.id, input);
      else await api.createEvent(input);
      await loadEvents();
      setEventFormOpen(false);
      showToast(editingEvent ? 'Event details updated.' : 'New event published.');
    } catch (error) {
      setEventFormError(error instanceof Error ? error.message : 'Unable to save this event.');
    } finally {
      setEventFormLoading(false);
    }
  }

  async function handleDeleteEvent(event: EventItem): Promise<void> {
    if (!window.confirm(`Delete “${event.name}”? This cannot be undone.`)) return;
    try {
      await api.deleteEvent(event.id);
      await loadEvents();
      showToast('Event deleted.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to delete event.', 'error');
    }
  }

  async function handleDeleteUser(target: AdminUser): Promise<void> {
    const message = `Permanently delete ${target.name} (${target.email}) and ${target.booking_count} booking record(s)? Confirmed ticket seats will be returned to event inventory.`;
    if (!window.confirm(message)) return;
    try {
      const result = await api.deleteAdminUser(target.id);
      setAdminUsers((current) => current.filter((item) => item.id !== target.id));
      setAdminPurchases((current) => current.filter((purchase) => purchase.purchaser.id !== target.id));
      await loadEvents();
      showToast(`User deleted. ${result.removed_bookings} booking record(s) removed.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to delete this user.', 'error');
    }
  }

  async function handleAddSeats(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!seatEvent) return;
    const seats = Number(seatCount);
    if (!Number.isInteger(seats) || seats < 1) {
      showToast('Add at least one whole seat.', 'error');
      return;
    }
    setSeatLoading(true);
    try {
      await api.addSeats(seatEvent.id, seats);
      await loadEvents();
      setSeatEvent(null);
      showToast(`${seats} seats added to ${seatEvent.name}.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to add seats.', 'error');
    } finally {
      setSeatLoading(false);
    }
  }

  const navItems: { id: Page; label: string }[] = [
    { id: 'events', label: 'Explore events' },
    { id: 'bookings', label: 'My bookings' },
    ...(user?.role === 'admin' ? [{ id: 'admin' as Page, label: 'Admin studio' }] : []),
  ];

  return (
    <div className="eventhub-shell min-h-screen bg-[#0d0b16] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0d0b16]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-5 px-5 py-4 lg:px-10">
          <button className="flex items-center gap-3" onClick={() => setPageAndClose('events')} aria-label="EventHub home">
            <img src="/EventHub_Panda_Ticket_Logo.png" alt="EventHub" className="h-11 w-auto" />
          </button>

          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => (
              <button key={item.id} onClick={() => setPageAndClose(item.id)} className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${page === item.id ? 'bg-white text-slate-950 shadow-sm ring-1 ring-slate-200' : 'text-slate-500 hover:bg-white/70 hover:text-slate-950'}`}>
                {item.label}
              </button>
            ))}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            {user ? <UserMenu user={user} onSignOut={signOut} /> : <div className="flex items-center gap-2"><button onClick={() => openAuth('login')} className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-white hover:text-slate-950">Log in</button><button onClick={() => openAuth('register')} className="rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-slate-950/15 transition hover:-translate-y-0.5 hover:bg-slate-800">Create account <ArrowRight className="ml-1 inline" size={15} /></button></div>}
          </div>

          <button className="rounded-xl p-2 text-slate-700 md:hidden" onClick={() => setMobileMenuOpen((value) => !value)} aria-label="Open navigation"><Menu size={22} /></button>
        </div>
        {mobileMenuOpen && <div className="border-t border-slate-200 bg-white px-5 py-4 md:hidden"><div className="flex flex-col gap-1">{navItems.map((item) => <button key={item.id} onClick={() => setPageAndClose(item.id)} className={`rounded-xl px-4 py-3 text-left text-sm font-semibold ${page === item.id ? 'bg-slate-100 text-slate-950' : 'text-slate-500'}`}>{item.label}</button>)}{user ? <button onClick={signOut} className="rounded-xl px-4 py-3 text-left text-sm font-semibold text-rose-600">Sign out</button> : <div className="flex gap-2 px-1 pt-2"><button onClick={() => { openAuth('login'); setMobileMenuOpen(false); }} className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-semibold">Log in</button><button onClick={() => { openAuth('register'); setMobileMenuOpen(false); }} className="flex-1 rounded-xl bg-slate-950 py-3 text-sm font-semibold text-white">Register</button></div>}</div></div>}
      </header>

      <main className="mx-auto max-w-[1440px] px-5 pb-16 pt-8 lg:px-10 lg:pt-12">
        {page === 'events' && <EventsPage user={user} events={visibleEvents} isLoading={isLoading} filters={filters} setFilters={setFilters} onBook={handleBookClick} onOpenAuth={() => openAuth('login')} />}
        {page === 'bookings' && <BookingsPage user={user} bookings={bookings} onOpenAuth={() => openAuth('login')} onCancel={handleCancelBooking} cancelLoading={cancelLoading} />}
        {page === 'admin' && user?.role === 'admin' && <AdminPage events={events} users={adminUsers} usersLoading={adminUsersLoading} onDeleteUser={handleDeleteUser} purchases={adminPurchases} purchasesLoading={adminPurchasesLoading} onCreate={openCreateEvent} onEdit={openEditEvent} onDelete={handleDeleteEvent} onAddSeats={setSeatEvent} />}
      </main>

      <footer className="mx-auto flex max-w-[1440px] flex-col gap-3 border-t border-white/10 px-5 py-7 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between lg:px-10"><p>© 2026 EventHub. Make the night worth remembering.</p><p className="flex items-center gap-2"><ShieldCheck size={14} className="text-[#a78bfa]" /> Secure ticketing, thoughtfully designed.</p></footer>

      {authOpen && <AuthModal mode={authMode} form={authForm} setForm={setAuthForm} error={authError} loading={authLoading} otpStep={registrationStep} otp={registrationOtp} setOtp={setRegistrationOtp} onResend={() => void handleResendOtp()} onClearError={() => setAuthError('')} onClose={() => setAuthOpen(false)} onSubmit={handleAuthSubmit} onModeChange={openAuth} />}
      {bookingEvent && <BookingModal event={bookingEvent} tickets={bookingTickets} setTickets={setBookingTickets} loading={bookingLoading} onClose={() => setBookingEvent(null)} onSubmit={handleBookingSubmit} />}
      {eventFormOpen && <EventFormModal form={eventForm} setForm={setEventForm} error={eventFormError} loading={eventFormLoading} editing={Boolean(editingEvent)} onClose={() => setEventFormOpen(false)} onSubmit={handleEventSubmit} />}
      {seatEvent && <SeatModal event={seatEvent} seats={seatCount} setSeats={setSeatCount} loading={seatLoading} onClose={() => setSeatEvent(null)} onSubmit={handleAddSeats} />}
      {toast && <div className={`fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-2xl ${toast.tone === 'success' ? 'bg-slate-950' : 'bg-rose-600'}`}><span className={`flex h-6 w-6 items-center justify-center rounded-full ${toast.tone === 'success' ? 'bg-emerald-500' : 'bg-rose-400'}`}>{toast.tone === 'success' ? <Check size={14} /> : <X size={14} />}</span>{toast.message}</div>}
    </div>
  );
}

function UserMenu({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  return <div className="group relative"><button className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 shadow-sm"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-700">{getInitials(user.name)}</span><span className="hidden text-left lg:block"><span className="block max-w-[110px] truncate text-xs font-bold text-slate-800">{user.name}</span><span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{user.role} <ChevronDown size={11} /></span></span></button><div className="invisible absolute right-0 top-full z-20 mt-2 w-48 translate-y-1 rounded-2xl border border-slate-200 bg-white p-2 opacity-0 shadow-xl transition group-hover:visible group-hover:translate-y-0 group-hover:opacity-100"><div className="border-b border-slate-100 px-3 py-2"><p className="text-xs font-bold text-slate-900">Signed in as</p><p className="mt-1 truncate text-xs text-slate-500">{user.email}</p></div><button onClick={onSignOut} className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50"><LogOut size={14} /> Sign out</button></div></div>;
}

function EventsPage({ user, events, isLoading, filters, setFilters, onBook, onOpenAuth }: { user: User | null; events: EventItem[]; isLoading: boolean; filters: EventFilters; setFilters: (filters: EventFilters) => void; onBook: (event: EventItem) => void; onOpenAuth: () => void }) {
  const clearFilters = (): void => setFilters(emptyFilters);
  const hasFilters = Object.values(filters).some(Boolean);

  return <div className="space-y-10">
    <section className="hero-panel relative overflow-hidden rounded-[30px] border border-white/10 bg-slate-950 px-6 py-10 text-white shadow-2xl shadow-black/30 sm:px-10 lg:px-14 lg:py-14"><div className="relative grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]"><div><div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-3 py-1.5 text-xs font-semibold text-slate-200"><Sparkles size={14} className="text-orange-300" /> Discover · Book · Enjoy</div><h1 className="font-display text-4xl font-bold leading-[1.08] tracking-[-0.04em] sm:text-5xl lg:text-6xl">Your next great event awaits.</h1><p className="mt-5 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">From concerts to workshops, find the moments that make a city feel alive.</p><div className="mt-8 flex flex-wrap gap-3"><button onClick={() => document.getElementById('discover')?.scrollIntoView({ behavior: 'smooth' })} className="rounded-xl bg-orange-400 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-orange-400/20 transition hover:-translate-y-0.5 hover:bg-orange-300">Browse events <ArrowRight className="ml-1 inline" size={16} /></button>{!user && <button onClick={onOpenAuth} className="rounded-xl border border-white/15 bg-white/10 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/15">Join EventHub</button>}</div></div><div className="overflow-hidden rounded-[22px] border border-white/10 shadow-xl shadow-black/40"><img src={heroImage} alt="EventHub — find and book your next event" className="h-64 w-full object-cover sm:h-80 lg:h-[340px]" /></div></div></section>

    <section id="discover" className="space-y-6"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-orange-600">Popular events</p><h2 className="font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Something for everyone</h2><p className="mt-2 text-sm text-slate-500">Real people, real places, and a calendar full of good reasons to go out.</p></div></div>
      <FilterBar filters={filters} setFilters={setFilters} clearFilters={clearFilters} hasFilters={hasFilters} />
      {isLoading ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3"><EventSkeleton /><EventSkeleton /><EventSkeleton /></div> : events.length ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{events.map((event) => <EventCard key={event.id} event={event} onBook={onBook} />)}</div> : <EmptyEvents hasFilters={hasFilters} clearFilters={clearFilters} />}
    </section>
  </div>;
}

function FilterBar({ filters, setFilters, clearFilters, hasFilters }: { filters: EventFilters; setFilters: (filters: EventFilters) => void; clearFilters: () => void; hasFilters: boolean }) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  function updateFilter(key: keyof EventFilters, value: string): void {
    setFilters({ ...filters, [key]: value });
  }

  function formatDateInput(value: Date): string {
    return value.toISOString().slice(0, 10);
  }

  function setThisWeek(): void {
    const today = new Date();
    const nextWeek = new Date(today);
    nextWeek.setDate(today.getDate() + 7);
    setFilters({ ...emptyFilters, startDate: formatDateInput(today), endDate: formatDateInput(nextWeek) });
  }

  function setBudgetFriendly(): void {
    setFilters({ ...emptyFilters, maxPrice: '75' });
  }

  return <div className="eventhub-filter rounded-2xl border border-white/10 bg-white/[0.06] p-3 shadow-sm backdrop-blur-xl sm:p-4">
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
      <label className="relative min-w-0 flex-1"><Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} /><input value={filters.keyword} onChange={(event) => updateFilter('keyword', event.target.value)} placeholder="Search events, venues, or vibes" className="field pl-10" /></label>
      <label className="relative lg:w-48"><Filter className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} /><select value={filters.category} onChange={(event) => updateFilter('category', event.target.value)} className="field pl-10"><option value="">Every category</option><option value="concert">Concerts</option><option value="conference">Workshops</option><option value="sports">Sports</option><option value="theatre">Theatre</option></select></label>
      <button onClick={() => setAdvancedOpen((value) => !value)} className={`flex h-11 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-bold transition ${advancedOpen || activeFilterCount > 1 ? 'border-[#8b5cf6]/60 bg-[#8b5cf6]/15 text-[#d7c6ff]' : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'}`}><Settings2 size={15} /> Filters {activeFilterCount > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#8b5cf6] px-1.5 text-[10px] text-white">{activeFilterCount}</span>}<ChevronDown className={`transition ${advancedOpen ? 'rotate-180' : ''}`} size={15} /></button>
      <button onClick={clearFilters} disabled={!hasFilters} className="flex h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-500 transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"><X size={15} /> Clear</button>
    </div>
    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3"><span className="mr-1 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Quick picks</span><button onClick={clearFilters} className={`quick-filter ${!hasFilters ? 'quick-filter-active' : ''}`}>All experiences</button><button onClick={() => updateFilter('category', 'concert')} className={`quick-filter ${filters.category === 'concert' ? 'quick-filter-active' : ''}`}>Concerts</button><button onClick={() => updateFilter('category', 'conference')} className={`quick-filter ${filters.category === 'conference' ? 'quick-filter-active' : ''}`}>Workshops</button><button onClick={setThisWeek} className={`quick-filter ${filters.startDate ? 'quick-filter-active' : ''}`}>This week</button><button onClick={setBudgetFriendly} className={`quick-filter ${filters.maxPrice === '75' ? 'quick-filter-active' : ''}`}>Under ₹75</button></div>
    {advancedOpen && <div className="mt-4 grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-2 lg:grid-cols-4"><label><span className="filter-label">From</span><input type="date" value={filters.startDate} onChange={(event) => updateFilter('startDate', event.target.value)} className="field" /></label><label><span className="filter-label">To</span><input type="date" value={filters.endDate} onChange={(event) => updateFilter('endDate', event.target.value)} className="field" /></label><label><span className="filter-label">Minimum price</span><input type="number" min="0" value={filters.minPrice} onChange={(event) => updateFilter('minPrice', event.target.value)} placeholder="₹0" className="field" /></label><label><span className="filter-label">Maximum price</span><input type="number" min="0" value={filters.maxPrice} onChange={(event) => updateFilter('maxPrice', event.target.value)} placeholder="No limit" className="field" /></label></div>}
  </div>;
}

function EventCard({ event, onBook }: { event: EventItem; onBook: (event: EventItem) => void }) {
  const status = getEventStatus(event);
  const category = categoryStyles[event.category];
  const isBookable = status === 'upcoming';
  return <article className="event-card group flex min-h-[370px] flex-col overflow-hidden rounded-[24px] border border-white/10 bg-white/[0.06] shadow-sm transition duration-300 hover:-translate-y-1 hover:border-[#8b5cf6]/60 hover:bg-white/[0.09] hover:shadow-xl hover:shadow-black/20"><div className="relative h-40 overflow-hidden bg-slate-900"><img src={eventImages[event.category]} alt={`${category.label} event at ${event.venue}`} className="h-full w-full object-cover opacity-80 transition duration-500 group-hover:scale-105 group-hover:opacity-95" /><div className="absolute inset-0 bg-gradient-to-t from-[#151221] via-[#151221]/20 to-transparent" /><div className="absolute inset-x-4 top-4 flex items-start justify-between"><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${category.color}`}>{category.label}</span><span className="rounded-lg bg-black/30 px-2 py-1 font-mono text-[10px] font-bold tracking-widest text-white/80 backdrop-blur-sm">{event.event_code}</span></div><div className="absolute bottom-4 left-4 flex items-center gap-2 text-xs font-semibold text-white/90"><CalendarDays size={14} /> {formatDate(event.date_time)}</div></div><div className="flex flex-1 flex-col p-5"><div className="flex items-start justify-between gap-3"><h3 className="font-display text-xl font-bold leading-tight tracking-tight text-slate-950">{event.name}</h3><span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${status === 'upcoming' ? 'bg-emerald-400' : status === 'sold-out' ? 'bg-orange-400' : 'bg-slate-300'}`} title={status} /></div><div className="mt-4 space-y-2 text-sm text-slate-500"><p className="flex items-center gap-2"><MapPin size={15} className="text-slate-400" />{event.venue}</p><p className="flex items-center gap-2"><Clock3 size={15} className="text-slate-400" />{formatTime(event.date_time)} · Doors open 30m early</p></div><div className="mt-auto flex items-end justify-between gap-4 border-t border-slate-100 pt-5"><div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">From</p><p className="mt-0.5 font-display text-xl font-bold text-slate-950">{currency.format(event.ticket_price)}</p></div><div className="text-right"><p className={`text-xs font-bold ${event.seats_available > 0 ? 'text-emerald-600' : 'text-slate-400'}`}>{event.seats_available > 0 ? `${event.seats_available} seats left` : status === 'sold-out' ? 'Sold out' : 'Event ended'}</p><button onClick={() => onBook(event)} disabled={!isBookable} title={!isBookable ? (status === 'sold-out' ? 'This event is sold out' : 'This event has already started') : 'Book tickets'} className={`mt-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${isBookable ? 'bg-slate-950 text-white shadow-lg shadow-slate-950/10 hover:-translate-y-0.5 hover:bg-orange-500 hover:text-slate-950' : 'cursor-not-allowed bg-slate-100 text-slate-400'}`}>{isBookable ? 'Book tickets' : status === 'sold-out' ? 'Sold out' : 'Started'}</button></div></div></div></article>;
}

function EventSkeleton() {
  return <div className="min-h-[340px] animate-pulse overflow-hidden rounded-[24px] border border-slate-200 bg-white"><div className="h-32 bg-slate-200" /><div className="space-y-4 p-5"><div className="h-6 w-2/3 rounded bg-slate-200" /><div className="h-4 w-full rounded bg-slate-100" /><div className="h-4 w-4/5 rounded bg-slate-100" /><div className="mt-16 h-12 rounded bg-slate-100" /></div></div>;
}

function EmptyEvents({ hasFilters, clearFilters }: { hasFilters: boolean; clearFilters: () => void }) {
  return <div className="rounded-[24px] border border-dashed border-slate-300 bg-white px-6 py-16 text-center"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><Search size={24} /></div><h3 className="mt-5 font-display text-xl font-bold">No events match that search</h3><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">Try widening your dates, choosing another category, or clearing the filters to see every experience.</p>{hasFilters && <button onClick={clearFilters} className="mt-5 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-bold text-white">Clear filters</button>}</div>;
}

function BookingsPage({ user, bookings, onOpenAuth, onCancel, cancelLoading }: { user: User | null; bookings: Booking[]; onOpenAuth: () => void; onCancel: (booking: Booking) => Promise<void>; cancelLoading: string | null }) {
  if (!user) return <section className="mx-auto max-w-xl py-16 text-center"><div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-100 text-orange-700"><Ticket size={28} /></div><p className="mt-6 text-xs font-bold uppercase tracking-[0.2em] text-orange-600">Your plans, all in one place</p><h1 className="mt-3 font-display text-4xl font-bold tracking-tight">Sign in to see your bookings</h1><p className="mt-4 text-sm leading-6 text-slate-500">Keep every ticket close, review your details, and cancel eligible bookings in a few clicks.</p><button onClick={onOpenAuth} className="mt-7 rounded-xl bg-slate-950 px-5 py-3 text-sm font-bold text-white">Log in to continue <ArrowRight className="ml-1 inline" size={15} /></button></section>;
  return <section className="space-y-8"><div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-orange-600">Your EventHub</p><h1 className="font-display text-4xl font-bold tracking-tight">My bookings</h1><p className="mt-2 text-sm text-slate-500">Your tickets, neatly sorted and ready when you are.</p></div><div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm"><span className="font-bold text-slate-950">{bookings.filter((booking) => booking.status === 'confirmed').length}</span><span className="ml-1 text-slate-500">active {bookings.length === 1 ? 'booking' : 'bookings'}</span></div></div>{bookings.length ? <div className="space-y-4">{bookings.map((booking) => <BookingRow key={booking.id} booking={booking} onCancel={onCancel} loading={cancelLoading === booking.id} />)}</div> : <div className="rounded-[24px] border border-dashed border-slate-300 bg-white px-6 py-16 text-center"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><CalendarDays size={24} /></div><h3 className="mt-5 font-display text-xl font-bold">Nothing booked yet</h3><p className="mt-2 text-sm text-slate-500">Your next story is waiting in Explore events.</p></div>}</section>;
}

function BookingRow({ booking, onCancel, loading }: { booking: Booking; onCancel: (booking: Booking) => Promise<void>; loading: boolean }) {
  const started = new Date(booking.event.date_time) <= new Date();
  const canCancel = booking.status === 'confirmed' && !started;
  return <article className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between"><div className="flex min-w-0 items-start gap-4"><div className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-slate-950 text-orange-300 sm:flex"><Ticket size={23} /></div><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${booking.status === 'confirmed' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{booking.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}</span><span className="font-mono text-[10px] font-bold tracking-widest text-slate-400">#{booking.id.slice(-7).toUpperCase()}</span></div><h2 className="mt-2 truncate font-display text-xl font-bold text-slate-950">{booking.event.name}</h2><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500"><span className="flex items-center gap-1.5"><CalendarDays size={14} />{formatDate(booking.event.date_time)}</span><span className="flex items-center gap-1.5"><MapPin size={14} />{booking.event.venue}</span></div></div></div><div className="grid grid-cols-3 gap-5 border-t border-slate-100 pt-4 text-sm md:border-l md:border-t-0 md:pl-6 md:pt-0"><div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Tickets</p><p className="mt-1 font-bold text-slate-950">{booking.tickets}</p></div><div><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Paid</p><p className="mt-1 font-bold text-slate-950">{currency.format(booking.total_price)}</p></div><div className="text-right"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Booked</p><p className="mt-1 font-semibold text-slate-600">{new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(booking.booking_date))}</p></div></div></div>{canCancel && <div className="mt-5 flex justify-end border-t border-slate-100 pt-4"><button onClick={() => void onCancel(booking)} disabled={loading} className="rounded-xl px-3 py-2 text-sm font-bold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50">{loading ? 'Cancelling…' : 'Cancel booking'}</button></div>}{booking.status === 'confirmed' && started && <p className="mt-4 border-t border-slate-100 pt-4 text-xs font-semibold text-slate-400">This event has started, so cancellation is no longer available.</p>}</article>;
}

function AdminPage({ events, users, usersLoading, onDeleteUser, purchases, purchasesLoading, onCreate, onEdit, onDelete, onAddSeats }: {
  events: EventItem[]; users: AdminUser[]; usersLoading: boolean; onDeleteUser: (target: AdminUser) => Promise<void>;
  purchases: PurchaseRecord[]; purchasesLoading: boolean;
  onCreate: () => void; onEdit: (event: EventItem) => void;
  onDelete: (event: EventItem) => Promise<void>; onAddSeats: (event: EventItem) => void;
}) {
  const confirmedTickets = purchases.filter((purchase) => purchase.status === 'confirmed').reduce((sum, purchase) => sum + purchase.tickets, 0);
  return <section className="space-y-8">
    <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between"><div><p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-orange-600">Operations desk</p><h1 className="font-display text-4xl font-bold tracking-tight">Admin studio</h1><p className="mt-2 text-sm text-slate-500">Manage events, inventory, and ticket purchases.</p></div><button onClick={onCreate} className="rounded-xl bg-slate-950 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-slate-950/10 transition hover:-translate-y-0.5 hover:bg-orange-500 hover:text-slate-950"><Plus className="mr-1 inline" size={16} /> Add event</button></div>
    <div className="grid gap-4 sm:grid-cols-3"><AdminStat icon={<CalendarDays size={18} />} label="Total events" value={String(events.length)} /><AdminStat icon={<Users size={18} />} label="Tickets sold" value={String(confirmedTickets)} /><AdminStat icon={<Settings2 size={18} />} label="Sold out" value={String(events.filter((event) => getEventStatus(event) === 'sold-out').length)} /></div>
    <AdminUsersTable users={users} loading={usersLoading} onDelete={onDeleteUser} />
    <PurchasesTable purchases={purchases} loading={purchasesLoading} />
    <div className="overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-sm"><div className="hidden grid-cols-[1.4fr_1fr_1fr_120px] gap-4 border-b border-slate-100 bg-slate-50 px-6 py-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 md:grid"><span>Event</span><span>Schedule</span><span>Inventory</span><span className="text-right">Manage</span></div><div className="divide-y divide-slate-100">{events.map((event) => <AdminRow key={event.id} event={event} onEdit={onEdit} onDelete={onDelete} onAddSeats={onAddSeats} />)}</div></div>
  </section>;
}

function AdminUsersTable({ users, loading, onDelete }: { users: AdminUser[]; loading: boolean; onDelete: (target: AdminUser) => Promise<void> }) {
  return <section className="overflow-hidden rounded-[24px] border border-white/10 bg-[#171421] shadow-sm">
    <div className="flex items-end justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-6"><div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-violet-300">Accounts</p><h2 className="mt-1 font-display text-xl font-bold text-white">Registered users</h2><p className="mt-1 text-xs text-slate-400">Account details are visible to admins only.</p></div><span className="rounded-full bg-violet-400/10 px-3 py-1 text-xs font-bold text-violet-200">{users.length} total</span></div>
    {loading ? <p className="px-6 py-8 text-sm text-slate-400">Loading users…</p> : users.length === 0 ? <p className="px-6 py-8 text-sm text-slate-400">No user accounts found.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-white/[0.025] text-[10px] font-bold uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-3">User</th><th className="px-5 py-3">Role</th><th className="px-5 py-3">Bookings</th><th className="px-5 py-3">Joined</th><th className="px-5 py-3 text-right">Manage</th></tr></thead><tbody className="divide-y divide-white/5">{users.map((item) => <tr key={item.id} className="align-middle"><td className="px-5 py-4"><p className="font-semibold text-slate-100">{item.name}</p><p className="mt-1 text-xs text-slate-400">{item.email}</p></td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${item.role === 'admin' ? 'bg-violet-400/10 text-violet-200' : 'bg-white/5 text-slate-300'}`}>{item.role}</span></td><td className="px-5 py-4 text-slate-300">{item.booking_count}</td><td className="px-5 py-4 text-slate-400">{new Intl.DateTimeFormat('en-IN', { dateStyle:'medium' }).format(new Date(item.created_at))}</td><td className="px-5 py-4 text-right">{item.role === 'admin' ? <span className="text-xs text-slate-500">Protected</span> : <button onClick={() => void onDelete(item)} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/15 px-3 py-2 text-xs font-bold text-rose-300 hover:bg-rose-400/10" aria-label={`Delete ${item.name}`}><Trash2 size={13} /> Delete</button>}</td></tr>)}</tbody></table></div>}
  </section>;
}

function PurchasesTable({ purchases, loading }: { purchases: PurchaseRecord[]; loading: boolean }) {
  return <section className="overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-sm">
    <div className="flex items-end justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6"><div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-orange-600">Sales</p><h2 className="mt-1 font-display text-xl font-bold">Ticket purchases</h2><p className="mt-1 text-xs text-slate-500">Buyer details are visible to admins only.</p></div><span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-bold text-violet-700">{purchases.length} total</span></div>
    {loading ? <p className="px-6 py-8 text-sm text-slate-500">Loading purchases…</p> : purchases.length === 0 ? <p className="px-6 py-8 text-sm text-slate-500">No tickets have been purchased yet.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[780px] text-left text-sm"><thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-400"><tr><th className="px-5 py-3">Purchaser</th><th className="px-5 py-3">Event</th><th className="px-5 py-3">Tickets</th><th className="px-5 py-3">Paid</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Purchased</th></tr></thead><tbody className="divide-y divide-slate-100">{purchases.map((purchase) => <tr key={purchase.id} className="align-top"><td className="px-5 py-4"><p className="font-semibold text-slate-900">{purchase.purchaser.name}</p><p className="mt-1 text-xs text-slate-500">{purchase.purchaser.email}</p></td><td className="px-5 py-4"><p className="font-semibold text-slate-800">{purchase.event.name}</p><p className="mt-1 text-xs text-slate-500">{purchase.event.event_code}</p></td><td className="px-5 py-4 font-semibold">{purchase.tickets}</td><td className="px-5 py-4 font-semibold">{currency.format(purchase.total_price)}</td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${purchase.status === 'confirmed' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{purchase.status}</span></td><td className="px-5 py-4 text-slate-500">{new Intl.DateTimeFormat('en-IN', { dateStyle:'medium', timeStyle:'short' }).format(new Date(purchase.booking_date))}</td></tr>)}</tbody></table></div>}
  </section>;
}

function AdminStat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600">{icon}</span><div><p className="text-xs font-semibold text-slate-400">{label}</p><p className="mt-0.5 font-display text-2xl font-bold">{value}</p></div></div>;
}

function AdminRow({ event, onEdit, onDelete, onAddSeats }: { event: EventItem; onEdit: (event: EventItem) => void; onDelete: (event: EventItem) => Promise<void>; onAddSeats: (event: EventItem) => void }) {
  const status = getEventStatus(event);
  return <div className="grid gap-4 px-5 py-5 md:grid-cols-[1.4fr_1fr_1fr_120px] md:items-center md:px-6"><div><div className="flex items-center gap-2"><span className="font-mono text-[10px] font-bold tracking-widest text-slate-400">{event.event_code}</span><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${status === 'upcoming' ? 'bg-emerald-50 text-emerald-700' : status === 'sold-out' ? 'bg-orange-50 text-orange-700' : 'bg-slate-100 text-slate-500'}`}>{status === 'upcoming' ? 'Live' : status === 'sold-out' ? 'Sold out' : 'Past'}</span></div><h3 className="mt-1 font-display text-lg font-bold">{event.name}</h3><p className="mt-1 flex items-center gap-1 text-xs text-slate-500"><MapPin size={12} />{event.venue}</p></div><div><p className="text-xs font-semibold text-slate-800">{formatDate(event.date_time)}</p><p className="mt-1 text-xs text-slate-500">{formatTime(event.date_time)}</p></div><div><p className="text-sm font-bold text-slate-900">{event.seats_available} seats</p><button onClick={() => onAddSeats(event)} className="mt-1 text-xs font-bold text-orange-600 hover:text-orange-700">+ Add seats</button></div><div className="flex gap-2 md:justify-end"><button onClick={() => onEdit(event)} className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:border-slate-400 hover:text-slate-950" aria-label={`Edit ${event.name}`}><Edit3 size={15} /></button><button onClick={() => void onDelete(event)} className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-rose-500 transition hover:border-rose-200 hover:bg-rose-50" aria-label={`Delete ${event.name}`}><Trash2 size={15} /></button></div></div>;
}

function ModalShell({ title, eyebrow, children, onClose, wide = false }: { title: string; eyebrow?: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  return <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-sm sm:items-center sm:p-5"><div className={`max-h-[92vh] w-full overflow-y-auto rounded-t-[28px] bg-white shadow-2xl sm:rounded-[28px] ${wide ? 'max-w-2xl' : 'max-w-md'}`}><div className="sticky top-0 z-10 flex items-start justify-between border-b border-slate-100 bg-white px-6 py-5 sm:px-7"><div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-orange-600">{eyebrow || 'EventHub'}</p><h2 className="mt-1 font-display text-2xl font-bold tracking-tight">{title}</h2></div><button onClick={onClose} className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-950" aria-label="Close"><X size={19} /></button></div>{children}</div></div>;
}

function AuthModal({ mode, form, setForm, error, loading, otpStep, otp, setOtp, onResend, onClearError, onClose, onSubmit, onModeChange }: {
  mode: AuthMode; form: { name: string; email: string; password: string };
  setForm: (form: { name: string; email: string; password: string }) => void;
  error: string; loading: boolean; otpStep: boolean; otp: string; setOtp: (otp: string) => void;
  onResend: () => void; onClearError: () => void; onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>; onModeChange: (mode: AuthMode) => void;
}) {
  const verifying = mode === 'register' && otpStep;
  const [passwordVisible, setPasswordVisible] = useState(false);
  function updateForm(key: keyof typeof form, value: string): void {
    setForm({ ...form, [key]:value });
    onClearError();
  }
  function updateOtp(value: string): void {
    setOtp(value.replace(/\D/g, '').slice(0, 6));
    onClearError();
  }
  return <ModalShell title={mode === 'login' ? 'Welcome back' : verifying ? 'Verify your email' : 'Create your account'} eyebrow={mode === 'login' ? 'Member sign in' : 'Join EventHub'} onClose={onClose}>
    <form onSubmit={(event) => void onSubmit(event)} className="space-y-4 p-6 sm:p-7">
      <p className="-mt-1 text-sm leading-6 text-slate-500">{mode === 'login' ? 'Sign in to book events and keep your plans in one place.' : verifying ? 'Your code is on its way. Enter it below to finish creating your account.' : 'Create an account to book tickets. We’ll verify your email with a one-time code.'}</p>
      {mode === 'register' && !verifying && <label className="block"><span className="label">Full name</span><span className="relative block"><UserPlus size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" /><input autoFocus value={form.name} onChange={(event) => updateForm('name', event.target.value)} placeholder="Maya Chen" autoComplete="name" className="field pl-10" /></span></label>}
      <label className="block"><span className="label">Email address</span><span className="relative block"><Mail size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" /><input autoFocus={mode === 'login'} readOnly={verifying} type="email" value={form.email} onChange={(event) => updateForm('email', event.target.value)} placeholder="you@example.com" autoComplete="email" className="field pl-10 read-only:opacity-70" /></span></label>
      {!verifying && <label className="block"><span className="label">Password</span><span className="relative block"><LockKeyhole size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" /><input type={passwordVisible ? 'text' : 'password'} value={form.password} onChange={(event) => updateForm('password', event.target.value)} placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter your password'} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} className="field pl-10 pr-12" /><button type="button" onClick={() => setPasswordVisible((visible) => !visible)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-slate-200" aria-label={passwordVisible ? 'Hide password' : 'Show password'}>{passwordVisible ? <EyeOff size={16} /> : <Eye size={16} />}</button></span>{mode === 'register' && <span className="mt-1.5 block text-xs text-slate-500">Use at least 6 characters.</span>}</label>}
      {verifying && <>
        <div className="rounded-2xl border border-violet-400/15 bg-violet-400/[0.06] p-4"><p className="text-sm leading-6 text-slate-400">We sent a six-digit code to <span className="font-semibold text-slate-200">{form.email}</span>.</p></div>
        <label className="block"><span className="label">Verification code</span><input autoFocus type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(event) => updateOtp(event.target.value)} placeholder="000000" className="field text-center font-mono text-xl tracking-[0.4em]" /></label>
        <button type="button" disabled={loading} onClick={onResend} className="text-sm font-bold text-violet-300 hover:text-violet-200 disabled:opacity-60">Resend verification code</button>
      </>}
      {error && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/[0.09] px-3.5 py-3 text-sm font-semibold text-rose-200">{error}</p>}
      {import.meta.env.DEV && mode === 'login' && <div className="rounded-xl border border-white/5 bg-white/[0.035] p-3"><p className="text-xs font-bold text-slate-200">Preview accounts</p><div className="mt-2 grid grid-cols-2 gap-2"><button type="button" onClick={() => { setForm({ ...form, email:'demo@northstar.test', password:'demo123' }); onClearError(); }} className="rounded-lg border border-violet-300/20 bg-violet-300/[0.08] px-2.5 py-2 text-xs font-semibold text-violet-100 transition hover:bg-violet-300/[0.15]">Fill test member</button><button type="button" onClick={() => { setForm({ ...form, email:'admin@northstar.test', password:'admin123' }); onClearError(); }} className="rounded-lg border border-white/10 px-2.5 py-2 text-xs font-semibold text-slate-300 transition hover:bg-white/[0.06]">Fill admin</button></div></div>}
      <button disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-violet-950/30 transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60">
        {loading ? 'Please wait…' : mode === 'login' ? <><LogIn size={16} /> Sign in</> : verifying ? <><ShieldCheck size={16} /> Verify and create account</> : <><UserPlus size={16} /> Send verification code</>}
      </button>
      {!verifying && <p className="pt-1 text-center text-sm text-slate-500">{mode === 'login' ? 'New to EventHub?' : 'Already have an account?'} <button type="button" onClick={() => onModeChange(mode === 'login' ? 'register' : 'login')} className="font-bold text-violet-300 hover:text-violet-200">{mode === 'login' ? 'Create account' : 'Sign in'}</button></p>}
    </form>
  </ModalShell>;
}

function BookingModal({ event, tickets, setTickets, loading, onClose, onSubmit }: { event: EventItem; tickets: number; setTickets: (tickets: number) => void; loading: boolean; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void> }) {
  return <ModalShell title="Reserve your seats" eyebrow="Almost there" onClose={onClose}><form onSubmit={(formEvent) => void onSubmit(formEvent)} className="p-6 sm:p-7"><div className="rounded-2xl bg-slate-50 p-4"><p className="font-display text-lg font-bold">{event.name}</p><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500"><span className="flex items-center gap-1"><CalendarDays size={13} />{formatDate(event.date_time)}</span><span className="flex items-center gap-1"><MapPin size={13} />{event.venue}</span></div></div><div className="mt-7 flex items-center justify-between"><div><p className="text-sm font-bold text-slate-950">How many tickets?</p><p className="mt-1 text-xs text-slate-500">Up to {event.seats_available} seats available</p></div><div className="flex items-center gap-2 rounded-xl border border-slate-200 p-1"><button type="button" onClick={() => setTickets(Math.max(1, tickets - 1))} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Decrease tickets"><Minus size={15} /></button><span className="w-8 text-center text-sm font-bold">{tickets}</span><button type="button" onClick={() => setTickets(Math.min(event.seats_available, tickets + 1))} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Increase tickets"><Plus size={15} /></button></div></div><div className="mt-7 flex items-end justify-between border-t border-slate-100 pt-5"><div><p className="text-xs text-slate-500">Total today</p><p className="mt-1 font-display text-3xl font-bold">{currency.format(event.ticket_price * tickets)}</p></div><button disabled={loading} className="rounded-xl bg-slate-950 px-5 py-3 text-sm font-bold text-white transition hover:bg-orange-500 hover:text-slate-950 disabled:opacity-60">{loading ? 'Reserving…' : 'Confirm booking'}</button></div><p className="mt-5 text-center text-[11px] leading-5 text-slate-400">No payment is collected in preview mode. Your reservation is saved to your account.</p></form></ModalShell>;
}

function EventFormModal({ form, setForm, error, loading, editing, onClose, onSubmit }: { form: EventFormState; setForm: (form: EventFormState) => void; error: string; loading: boolean; editing: boolean; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void> }) {
  function update(key: keyof EventFormState, value: string): void {
    setForm({ ...form, [key]: value });
  }
  return <ModalShell title={editing ? 'Edit event' : 'Publish an event'} eyebrow="Admin studio" onClose={onClose} wide><form onSubmit={(event) => void onSubmit(event)} className="grid gap-5 p-6 sm:grid-cols-2 sm:p-7"><label className="block"><span className="label">Event code</span><input value={form.event_code} onChange={(event) => update('event_code', event.target.value)} placeholder="AUR-2703" className="field font-mono uppercase" /></label><label className="block"><span className="label">Category</span><select value={form.category} onChange={(event) => update('category', event.target.value)} className="field"><option value="concert">Concert</option><option value="conference">Conference</option><option value="sports">Sports</option><option value="theatre">Theatre</option></select></label><label className="block sm:col-span-2"><span className="label">Event name</span><input value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="An unforgettable evening" className="field" /></label><label className="block sm:col-span-2"><span className="label">Venue</span><input value={form.venue} onChange={(event) => update('venue', event.target.value)} placeholder="The Glasshouse, Brooklyn" className="field" /></label><label className="block"><span className="label">Date and time</span><input type="datetime-local" value={form.date_time} onChange={(event) => update('date_time', event.target.value)} className="field" /></label><label className="block"><span className="label">Ticket price (₹)</span><input type="number" min="0" step="1" value={form.ticket_price} onChange={(event) => update('ticket_price', event.target.value)} className="field" /></label><label className="block"><span className="label">Seats available</span><input type="number" min="0" step="1" value={form.seats_available} onChange={(event) => update('seats_available', event.target.value)} className="field" /></label>{error && <p className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm font-semibold text-rose-700 sm:col-span-2">{error}</p>}<div className="flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={onClose} className="rounded-xl px-4 py-3 text-sm font-bold text-slate-500 hover:bg-slate-100">Cancel</button><button disabled={loading} className="rounded-xl bg-slate-950 px-5 py-3 text-sm font-bold text-white disabled:opacity-60">{loading ? 'Saving…' : editing ? 'Save changes' : 'Publish event'}</button></div></form></ModalShell>;
}

function SeatModal({ event, seats, setSeats, loading, onClose, onSubmit }: { event: EventItem; seats: string; setSeats: (seats: string) => void; loading: boolean; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void> }) {
  return <ModalShell title="Add seats" eyebrow="Inventory" onClose={onClose}><form onSubmit={(formEvent) => void onSubmit(formEvent)} className="p-6 sm:p-7"><p className="text-sm leading-6 text-slate-500">Increase availability for <span className="font-bold text-slate-900">{event.name}</span> without changing any existing bookings.</p><label className="mt-6 block"><span className="label">Seats to add</span><input autoFocus type="number" min="1" step="1" value={seats} onChange={(formEvent) => setSeats(formEvent.target.value)} className="field" /></label><div className="mt-6 flex justify-end gap-2"><button type="button" onClick={onClose} className="rounded-xl px-4 py-3 text-sm font-bold text-slate-500 hover:bg-slate-100">Cancel</button><button disabled={loading} className="rounded-xl bg-slate-950 px-5 py-3 text-sm font-bold text-white disabled:opacity-60">{loading ? 'Adding…' : 'Add seats'}</button></div></form></ModalShell>;
}

export default App;
