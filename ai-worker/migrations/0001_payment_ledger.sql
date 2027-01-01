-- LET'S LEARN Paystack test-mode payment ledger.
-- Do not apply until a Cloudflare D1 database exists and is bound to this Worker as LL_DB.
-- Amounts are stored in pesewas. Never accept amounts or plans from the browser as authoritative.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS payments (
 reference TEXT PRIMARY KEY,
 uid TEXT NOT NULL,
 plan TEXT NOT NULL CHECK (plan IN ('plus','premium')),
 amount INTEGER NOT NULL CHECK (amount > 0),
 currency TEXT NOT NULL CHECK (currency = 'GHS'),
 status TEXT NOT NULL CHECK (status IN ('pending','success','failed')),
 access_code TEXT,
 channel TEXT,
 created_at TEXT NOT NULL,
 paid_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_payments_uid_created ON payments(uid, created_at DESC);

CREATE TABLE IF NOT EXISTS entitlements (
 uid TEXT PRIMARY KEY,
 plan TEXT NOT NULL CHECK (plan IN ('plus','premium')),
 status TEXT NOT NULL CHECK (status IN ('active','expired','cancelled')),
 starts_at TEXT NOT NULL,
 expires_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_entitlements_expiry ON entitlements(status, expires_at);

CREATE TABLE IF NOT EXISTS webhook_events (
 event_id TEXT PRIMARY KEY,
 received_at TEXT NOT NULL
);
