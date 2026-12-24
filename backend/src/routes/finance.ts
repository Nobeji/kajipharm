// Suppliers, payees, expenses, approvals, budgets, advances and recurring bills.
import { Router } from 'express';
import { z } from 'zod';
import { db, one, rows, tx } from '../db.js';
import { admin, staff } from '../lib/auth.js';
import { amount, date, fail, id, method, money, month, optional, optionalId, parse, text } from '../lib/http.js';

export const suppliersRouter = Router();
export const payeesRouter = Router();
export const expensesRouter = Router();
export const budgetsRouter = Router();
export const advancesRouter = Router();
export const recurringRouter = Router();

suppliersRouter.use(staff);
const supplierSchema = z.object({ name: text, phone: optional, address: optional });
suppliersRouter.get('/', async (_req, res) => {
  res.json(
    await rows(`SELECT s.*, COALESCE(SUM(p.total), 0) AS bought, COALESCE(SUM(p.total - p.paid), 0) AS owed
      FROM suppliers s LEFT JOIN purchases p ON p.supplier_id = s.id WHERE s.is_active GROUP BY s.id ORDER BY s.name`),
  );
});
suppliersRouter.post('/', async (req, res) => {
  const b = parse(supplierSchema, req.body);
  res.status(201).json(await one('INSERT INTO suppliers (name, phone, address) VALUES ($1,$2,$3) RETURNING *', [b.name, b.phone, b.address]));
});
suppliersRouter.put('/:id', async (req, res) => {
  const b = parse(supplierSchema, req.body);
  await db.query('UPDATE suppliers SET name=$1, phone=$2, address=$3 WHERE id=$4', [b.name, b.phone, b.address, parse(id, req.params.id)]);
  res.json({ ok: true });
});

const payeeSchema = z.object({ name: text, phone: optional, kind: text });
payeesRouter.get('/', async (_req, res) => {
  res.json(
    await rows(`SELECT p.*, COALESCE(SUM(e.amount) FILTER (WHERE e.status = 'approved'), 0) AS paid_total
      FROM payees p LEFT JOIN expenses e ON e.payee_id = p.id WHERE p.is_active GROUP BY p.id ORDER BY p.name`),
  );
});
payeesRouter.post('/', staff, async (req, res) => {
  const b = parse(payeeSchema, req.body);
  res.status(201).json(await one('INSERT INTO payees (name, phone, kind) VALUES ($1,$2,$3) RETURNING *', [b.name, b.phone, b.kind]));
});
payeesRouter.put('/:id', staff, async (req, res) => {
  const b = parse(payeeSchema, req.body);
  await db.query('UPDATE payees SET name=$1, phone=$2, kind=$3 WHERE id=$4', [b.name, b.phone, b.kind, parse(id, req.params.id)]);
  res.json({ ok: true });
});

const expenseSchema = z.object({
  spent_on: date,
  category: text,
  amount,
  payee_id: optionalId.default(null),
  method,
  note: optional,
  advance_id: optionalId.default(null),
});

// Admins see every expense; others see their own.
expensesRouter.get('/', async (req, res) => {
  res.json(
    await rows(
      `SELECT e.*, p.name AS payee, u.name AS by_name, d.name AS decided_name FROM expenses e
        LEFT JOIN payees p ON p.id = e.payee_id JOIN users u ON u.id = e.created_by LEFT JOIN users d ON d.id = e.decided_by
        WHERE $1::int IS NULL OR e.created_by = $1 ORDER BY e.spent_on DESC, e.id DESC LIMIT 500`,
      [req.user.role === 'admin' ? null : req.user.id],
    ),
  );
});

expensesRouter.post('/', async (req, res) => {
  const b = parse(expenseSchema, req.body);
  const isAdmin = req.user.role === 'admin';
  if (b.advance_id) {
    const adv = await one("SELECT user_id FROM advances WHERE id = $1 AND status = 'open'", [b.advance_id]);
    if (!adv || (!isAdmin && adv.user_id !== req.user.id)) fail(400, 'That advance is not open for you');
  }
  await db.query(
    `INSERT INTO expenses (spent_on, category, amount, payee_id, method, note, advance_id, created_by, status, decided_by, decided_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,CASE WHEN $9 = 'approved' THEN NOW() END)`,
    [b.spent_on, b.category, b.amount, b.payee_id, b.method, b.note, b.advance_id, req.user.id, isAdmin ? 'approved' : 'pending', isAdmin ? req.user.id : null],
  );
  res.status(201).json({ ok: true });
});

expensesRouter.post('/:id/decide', admin, async (req, res) => {
  const { status } = parse(z.object({ status: z.enum(['approved', 'rejected']) }), req.body);
  const r = await db.query("UPDATE expenses SET status=$1, decided_by=$2, decided_at=NOW() WHERE id=$3 AND status='pending'", [status, req.user.id, parse(id, req.params.id)]);
  if (!r.rowCount) fail(409, 'This expense was already decided');
  res.json({ ok: true });
});

budgetsRouter.use(admin);
budgetsRouter.get('/', async (req, res) => {
  const m = parse(month, req.query.month);
  res.json(
    await rows(
      `SELECT c.category, b.amount AS budget, COALESCE(s.spent, 0) AS spent
         FROM (SELECT category FROM budgets WHERE month = $1
               UNION SELECT category FROM expenses WHERE status = 'approved' AND to_char(spent_on, 'YYYY-MM') = $1) c
         LEFT JOIN budgets b ON b.category = c.category AND b.month = $1
         LEFT JOIN (SELECT category, SUM(amount) AS spent FROM expenses WHERE status = 'approved' AND to_char(spent_on, 'YYYY-MM') = $1 GROUP BY category) s
           ON s.category = c.category
        ORDER BY c.category`,
      [m],
    ),
  );
});
budgetsRouter.post('/', async (req, res) => {
  const b = parse(z.object({ category: text, month, amount: money }), req.body);
  await db.query('INSERT INTO budgets (category, month, amount) VALUES ($1,$2,$3) ON CONFLICT (category, month) DO UPDATE SET amount = EXCLUDED.amount', [b.category, b.month, b.amount]);
  res.status(201).json({ ok: true });
});

advancesRouter.get('/', async (req, res) => {
  res.json(
    await rows(
      `SELECT a.*, u.name AS staff, COALESCE((SELECT SUM(amount) FROM expenses WHERE advance_id = a.id AND status = 'approved'), 0) AS spent
         FROM advances a JOIN users u ON u.id = a.user_id WHERE $1::int IS NULL OR a.user_id = $1 ORDER BY a.id DESC LIMIT 300`,
      [req.user.role === 'admin' ? null : req.user.id],
    ),
  );
});
advancesRouter.get('/staff', admin, async (_req, res) => {
  res.json(await rows('SELECT id, name FROM users WHERE is_active ORDER BY name'));
});
advancesRouter.post('/', admin, async (req, res) => {
  const b = parse(z.object({ user_id: id, amount, purpose: text }), req.body);
  await db.query('INSERT INTO advances (user_id, amount, purpose, created_by) VALUES ($1,$2,$3,$4)', [b.user_id, b.amount, b.purpose, req.user.id]);
  res.status(201).json({ ok: true });
});
advancesRouter.post('/:id/settle', admin, async (req, res) => {
  const { returned } = parse(z.object({ returned: money }), req.body);
  await tx(async (c) => {
    const a = await one("SELECT * FROM advances WHERE id = $1 AND status = 'open' FOR UPDATE", [parse(id, req.params.id)], c);
    if (!a) fail(409, 'This advance is already settled');
    const pending = await one("SELECT 1 FROM expenses WHERE advance_id = $1 AND status = 'pending'", [a!.id], c);
    if (pending) fail(409, 'Approve or reject its pending expenses first');
    await c.query("UPDATE advances SET status = 'settled', returned = $1, settled_at = NOW() WHERE id = $2", [returned, a!.id]);
  });
  res.json({ ok: true });
});

recurringRouter.use(admin);
const recurringSchema = z.object({
  name: text,
  category: text,
  amount,
  payee_id: optionalId.default(null),
  method,
  frequency: z.enum(['weekly', 'monthly', 'yearly']),
  next_due: date,
});
recurringRouter.get('/', async (_req, res) => {
  res.json(
    await rows(`SELECT r.*, p.name AS payee, (r.next_due <= CURRENT_DATE) AS due FROM recurring_expenses r
      LEFT JOIN payees p ON p.id = r.payee_id WHERE r.is_active ORDER BY r.next_due`),
  );
});
recurringRouter.post('/', async (req, res) => {
  const b = parse(recurringSchema, req.body);
  await db.query('INSERT INTO recurring_expenses (name, category, amount, payee_id, method, frequency, next_due) VALUES ($1,$2,$3,$4,$5,$6,$7)', [
    b.name, b.category, b.amount, b.payee_id, b.method, b.frequency, b.next_due,
  ]);
  res.status(201).json({ ok: true });
});
recurringRouter.put('/:id', async (req, res) => {
  const b = parse(recurringSchema, req.body);
  await db.query('UPDATE recurring_expenses SET name=$1, category=$2, amount=$3, payee_id=$4, method=$5, frequency=$6, next_due=$7 WHERE id=$8', [
    b.name, b.category, b.amount, b.payee_id, b.method, b.frequency, b.next_due, parse(id, req.params.id),
  ]);
  res.json({ ok: true });
});
recurringRouter.delete('/:id', async (req, res) => {
  await db.query('UPDATE recurring_expenses SET is_active = FALSE WHERE id = $1', [parse(id, req.params.id)]);
  res.json({ ok: true });
});
recurringRouter.post('/:id/record', async (req, res) => {
  await tx(async (c) => {
    const r = await one('SELECT * FROM recurring_expenses WHERE id = $1 AND is_active FOR UPDATE', [parse(id, req.params.id)], c);
    if (!r) fail(404, 'Recurring expense not found');
    await c.query(
      `INSERT INTO expenses (spent_on, category, amount, payee_id, method, note, created_by, status, decided_by, decided_at)
       VALUES (CURRENT_DATE,$1,$2,$3,$4,$5,$6,'approved',$6,NOW())`,
      [r!.category, r!.amount, r!.payee_id, r!.method, r!.name, req.user.id],
    );
    const step = { weekly: '1 week', monthly: '1 month', yearly: '1 year' }[r!.frequency as 'weekly'];
    await c.query(`UPDATE recurring_expenses SET next_due = (next_due + INTERVAL '${step}')::date WHERE id = $1`, [r!.id]);
  });
  res.status(201).json({ ok: true });
});
