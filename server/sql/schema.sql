PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS registration_otps (
  email TEXT PRIMARY KEY, name TEXT NOT NULL, password_hash TEXT NOT NULL,
  otp_hash TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, last_sent_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY, event_code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL, venue TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('concert','conference','sports','theatre')),
  date_time TEXT NOT NULL, ticket_price REAL NOT NULL CHECK(ticket_price >= 0),
  seats_available INTEGER NOT NULL CHECK(seats_available >= 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS events_date_idx ON events(date_time);
CREATE INDEX IF NOT EXISTS events_category_idx ON events(category);
CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  tickets INTEGER NOT NULL CHECK(tickets >= 1), total_price REAL NOT NULL CHECK(total_price >= 0),
  booking_date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('confirmed','cancelled'))
);
CREATE INDEX IF NOT EXISTS bookings_user_idx ON bookings(user_id, booking_date DESC);
