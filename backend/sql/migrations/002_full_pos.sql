-- Full POS: auth sessions, customers & credit, purchasing, spending, invoices, stock counts.
-- Additive only: existing rows are kept.

ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'pharmacist';
ALTER TYPE payment_method ADD VALUE IF NOT EXISTS 'bank';
ALTER TYPE payment_method ADD VALUE IF NOT EXISTS 'credit';

ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS failed_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
ALTER TABLE users ALTER COLUMN phone DROP NOT NULL;
UPDATE users SET username = phone WHERE username IS NULL;
ALTER TABLE users ALTER COLUMN username SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_username ON users (LOWER(username));

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE medicines ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'General';
ALTER TABLE medicines ADD COLUMN IF NOT EXISTS unit TEXT NOT NULL DEFAULT 'piece';
ALTER TABLE medicines ADD COLUMN IF NOT EXISTS buying_price NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE medicines ADD COLUMN IF NOT EXISTS selling_price NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE medicines ADD COLUMN IF NOT EXISTS requires_prescription BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE medicines m SET buying_price = b.buying_price, selling_price = b.selling_price
  FROM (SELECT DISTINCT ON (medicine_id) medicine_id, buying_price, selling_price
          FROM batches ORDER BY medicine_id, expiry_date DESC) b
 WHERE b.medicine_id = m.id AND m.selling_price = 0;

CREATE TABLE customers (
  id           SERIAL PRIMARY KEY,
  name         TEXT NOT NULL,
  phone        TEXT,
  address      TEXT,
  credit_limit NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (credit_limit >= 0),
  is_active    BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE sales ADD COLUMN IF NOT EXISTS customer_id INTEGER REFERENCES customers(id);
ALTER TABLE sales ADD COLUMN IF NOT EXISTS change_due NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS voided_by INTEGER REFERENCES users(id);
ALTER TABLE sales ADD COLUMN IF NOT EXISTS void_reason TEXT;
CREATE SEQUENCE IF NOT EXISTS receipt_seq START 1001;

CREATE TABLE credit_payments (
  id          SERIAL PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  amount      NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  method      payment_method NOT NULL,
  reference   TEXT,
  created_by  INTEGER NOT NULL REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE suppliers (
  id         SERIAL PRIMARY KEY,
  name       TEXT NOT NULL,
  phone      TEXT,
  address    TEXT,
  is_active  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE purchases (
  id          SERIAL PRIMARY KEY,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
  invoice_ref TEXT,
  total       NUMERIC(14,2) NOT NULL CHECK (total >= 0),
  paid        NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (paid >= 0),
  created_by  INTEGER NOT NULL REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (paid <= total)
);

CREATE TABLE purchase_items (
  id            SERIAL PRIMARY KEY,
  purchase_id   INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  medicine_id   INTEGER NOT NULL REFERENCES medicines(id),
  batch_id      INTEGER REFERENCES batches(id) ON DELETE SET NULL,
  quantity      INTEGER NOT NULL CHECK (quantity > 0),
  buying_price  NUMERIC(12,2) NOT NULL,
  selling_price NUMERIC(12,2) NOT NULL
);

CREATE TABLE payees (
  id         SERIAL PRIMARY KEY,
  name       TEXT NOT NULL,
  phone      TEXT,
  kind       TEXT NOT NULL DEFAULT 'Vendor',
  is_active  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE advances (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  amount     NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  returned   NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (returned >= 0),
  purpose    TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','settled')),
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ
);

CREATE TABLE recurring_expenses (
  id         SERIAL PRIMARY KEY,
  name       TEXT NOT NULL,
  category   TEXT NOT NULL,
  amount     NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  payee_id   INTEGER REFERENCES payees(id),
  method     payment_method NOT NULL DEFAULT 'cash',
  frequency  TEXT NOT NULL CHECK (frequency IN ('weekly','monthly','yearly')),
  next_due   DATE NOT NULL,
  is_active  BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE expenses (
  id         SERIAL PRIMARY KEY,
  spent_on   DATE NOT NULL DEFAULT CURRENT_DATE,
  category   TEXT NOT NULL,
  amount     NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  payee_id   INTEGER REFERENCES payees(id),
  method     payment_method NOT NULL DEFAULT 'cash',
  note       TEXT,
  advance_id INTEGER REFERENCES advances(id),
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_by INTEGER NOT NULL REFERENCES users(id),
  decided_by INTEGER REFERENCES users(id),
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE budgets (
  id       SERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  month    TEXT NOT NULL CHECK (month ~ '^\d{4}-\d{2}$'),
  amount   NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  UNIQUE (category, month)
);

CREATE TABLE invoices (
  id          SERIAL PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  due_date    DATE NOT NULL,
  status      TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid','paid','cancelled')),
  note        TEXT,
  total       NUMERIC(14,2) NOT NULL CHECK (total >= 0),
  sale_id     INTEGER REFERENCES sales(id),
  created_by  INTEGER NOT NULL REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE invoice_items (
  id          SERIAL PRIMARY KEY,
  invoice_id  INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  medicine_id INTEGER NOT NULL REFERENCES medicines(id),
  quantity    INTEGER NOT NULL CHECK (quantity > 0),
  unit_price  NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0)
);

CREATE TABLE stock_counts (
  id         SERIAL PRIMARY KEY,
  note       TEXT,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE stock_count_items (
  id       SERIAL PRIMARY KEY,
  count_id INTEGER NOT NULL REFERENCES stock_counts(id) ON DELETE CASCADE,
  batch_id INTEGER NOT NULL REFERENCES batches(id),
  expected INTEGER NOT NULL,
  counted  INTEGER NOT NULL CHECK (counted >= 0)
);

ALTER TABLE stock_movements DROP CONSTRAINT IF EXISTS stock_movements_type_check;
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_type_check
  CHECK (type IN ('sale','restock','adjustment','void_return','purchase','count','write_off'));

CREATE TABLE settings (
  id             INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  name           TEXT NOT NULL DEFAULT 'KAJIPharm',
  address        TEXT NOT NULL DEFAULT 'Dar es Salaam, Tanzania',
  phone          TEXT NOT NULL DEFAULT '',
  tin            TEXT NOT NULL DEFAULT '',
  receipt_footer TEXT NOT NULL DEFAULT 'Thank you. Get well soon!',
  expiry_days    INTEGER NOT NULL DEFAULT 90 CHECK (expiry_days BETWEEN 1 AND 730)
);
INSERT INTO settings (id) VALUES (1) ON CONFLICT DO NOTHING;

-- The old demo logins used a password printed on the login screen: switch them off.
UPDATE users SET is_active = FALSE WHERE phone IN ('255700000001','255700000002') AND username = phone;
