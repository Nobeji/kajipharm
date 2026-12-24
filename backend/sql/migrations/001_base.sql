-- KAJIPharm POS - PostgreSQL schema
-- Run: psql -d kajipharm -f backend/sql/schema.sql


CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('admin', 'cashier');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payment_method AS ENUM ('cash', 'mpesa', 'mixx', 'airtel', 'insurance');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE sale_status AS ENUM ('completed', 'voided', 'pending_sync');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  phone         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          user_role NOT NULL DEFAULT 'cashier',
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS medicines (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  generic_name  TEXT,
  form          TEXT,          -- tablet, capsule, syrup, cream, etc.
  strength      TEXT,          -- e.g. 500mg, 100ml
  barcode       TEXT UNIQUE,
  reorder_level INTEGER NOT NULL DEFAULT 10 CHECK (reorder_level >= 0),
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_medicines_name ON medicines (LOWER(name));
CREATE INDEX IF NOT EXISTS idx_medicines_barcode ON medicines (barcode);

CREATE TABLE IF NOT EXISTS batches (
  id            SERIAL PRIMARY KEY,
  medicine_id   INTEGER NOT NULL REFERENCES medicines(id) ON DELETE RESTRICT,
  batch_number  TEXT NOT NULL,
  expiry_date   DATE NOT NULL,
  buying_price  NUMERIC(12,2) NOT NULL CHECK (buying_price >= 0),
  selling_price NUMERIC(12,2) NOT NULL CHECK (selling_price >= 0),
  quantity      INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  received_at   DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (medicine_id, batch_number)
);

-- FEFO: pick earliest-expiring non-expired stock first
CREATE INDEX IF NOT EXISTS idx_batches_fefo
  ON batches (medicine_id, expiry_date ASC, id ASC)
  WHERE quantity > 0;

CREATE INDEX IF NOT EXISTS idx_batches_expiry ON batches (expiry_date);

CREATE TABLE IF NOT EXISTS sales (
  id              SERIAL PRIMARY KEY,
  receipt_no      TEXT NOT NULL UNIQUE,
  cashier_id      INTEGER NOT NULL REFERENCES users(id),
  status          sale_status NOT NULL DEFAULT 'completed',
  subtotal        NUMERIC(12,2) NOT NULL CHECK (subtotal >= 0),
  discount        NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  total           NUMERIC(12,2) NOT NULL CHECK (total >= 0),
  payment_method  payment_method NOT NULL,
  payment_ref     TEXT,
  amount_tendered NUMERIC(12,2) NOT NULL DEFAULT 0,
  note            TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  synced_at       TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_sales_created_at ON sales (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_cashier ON sales (cashier_id, created_at DESC);

CREATE TABLE IF NOT EXISTS sale_items (
  id            SERIAL PRIMARY KEY,
  sale_id       INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  medicine_id   INTEGER NOT NULL REFERENCES medicines(id),
  batch_id      INTEGER NOT NULL REFERENCES batches(id),
  quantity      INTEGER NOT NULL CHECK (quantity > 0),
  unit_price    NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  buying_price  NUMERIC(12,2) NOT NULL DEFAULT 0, -- snapshot for profit reporting
  line_total    NUMERIC(12,2) NOT NULL CHECK (line_total >= 0)
);

CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items (sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_batch ON sale_items (batch_id);

CREATE TABLE IF NOT EXISTS sale_payments (
  id          SERIAL PRIMARY KEY,
  sale_id     INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  method      payment_method NOT NULL,
  amount      NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  reference   TEXT
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id            SERIAL PRIMARY KEY,
  batch_id      INTEGER NOT NULL REFERENCES batches(id),
  medicine_id   INTEGER NOT NULL REFERENCES medicines(id),
  type          TEXT NOT NULL CHECK (type IN ('sale', 'restock', 'adjustment', 'void_return')),
  quantity_delta INTEGER NOT NULL, -- negative for deductions
  reason        TEXT,
  reference_id  INTEGER, -- sale_id or related record
  created_by    INTEGER REFERENCES users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_batch ON stock_movements (batch_id, created_at DESC);

-- View: current stock per medicine (all non-zero batches)
CREATE OR REPLACE VIEW v_medicine_stock AS
SELECT
  m.id AS medicine_id,
  m.name,
  m.generic_name,
  m.form,
  m.strength,
  m.barcode,
  m.reorder_level,
  m.is_active,
  COALESCE(SUM(b.quantity), 0)::INTEGER AS total_quantity,
  MIN(CASE WHEN b.quantity > 0 THEN b.expiry_date END) AS next_expiry
FROM medicines m
LEFT JOIN batches b ON b.medicine_id = m.id
GROUP BY m.id;

