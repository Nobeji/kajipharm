# KAJIPharm POS

Pharmacy point of sale and inventory for KAJIPharm, Dar es Salaam.
React + Vite + Tailwind (`web/`), Express + PostgreSQL (`backend/`).

## Run

On a new Windows PC, follow [SETUP.md](SETUP.md): `setup.ps1` installs everything and serves on port 3000.

Manual setup:

```powershell
pnpm install
```

Copy `backend/.env.example` to `backend/.env` and set `DATABASE_URL`. Then:

```powershell
pnpm run setup
```

```powershell
pnpm build
```

```powershell
pnpm start
```

Open http://localhost:4100. One server serves both the API and the web app.

`pnpm run setup` creates the database if needed, applies `backend/sql/migrations/` and creates the
`kajiadmin` admin if it does not exist. It never resets an existing password. Change the default
password under **Settings** before real use. Add `--sample` (in `backend/`: `pnpm run setup --sample`)
to load sample medicines into an empty database.

For development, `pnpm dev` runs the API on 4100 and Vite on http://localhost:5180.

## What is in it

Dashboard, Sell (till with barcode search, receipts, WhatsApp), Sales history and voids, Invoices,
Customers, Credit, Medicines, Stock (batches, expiry, movements, counts), Purchases and suppliers,
Expenses, Approvals, Budgets, Advances, Recurring bills, Payees, Accounting, Reports, Staff, Settings.

## Security

- Passwords are bcrypt hashes; sessions are random tokens stored hashed in the database, sent as an
  HttpOnly, SameSite=Strict cookie, and expire after 12 hours.
- 5 wrong passwords lock an account for 15 minutes.
- Roles: **admin**, **pharmacist**, **cashier** (no buying prices or profit).
- Prices and stock are decided by the server. Sales take the earliest-expiring batch first.
- The server listens on this computer only. To reach it from other devices set `HOST=0.0.0.0`, put it
  behind HTTPS and set `COOKIE_SECURE=true`.

## Mobile app

`mobile/` (Expo) is the earlier client and has not been updated or tested against this version.
