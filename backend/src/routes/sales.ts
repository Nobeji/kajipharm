// Till sales, voids, invoices, customers and credit.
import { Router } from 'express';
import { z } from 'zod';
import { db, one, rows, tx, type Db } from '../db.js';
import { admin, staff, type SessionUser } from '../lib/auth.js';
import { amount, date, fail, id, method, money, optional, optionalId, parse, qty, text } from '../lib/http.js';
import { move } from './catalog.js';

export const salesRouter = Router();
export const invoicesRouter = Router();
export const customersRouter = Router();

const BALANCE = `(COALESCE((SELECT SUM(total) FROM sales WHERE customer_id = c.id AND payment_method = 'credit' AND status = 'completed'), 0)
  - COALESCE((SELECT SUM(amount) FROM credit_payments WHERE customer_id = c.id), 0))`;

interface SaleInput {
  items: { medicine_id: number; batch_id?: number; quantity: number; unit_price?: number }[];
  method: string;
  reference: string | null;
  discount: number;
  tendered?: number;
  customerId: number | null;
}

/** Records a sale atomically, taking stock from the earliest-expiring batches first (FEFO). */
export async function createSale(c: Db, user: SessionUser, input: SaleInput): Promise<number> {
  const lines: { medicine_id: number; batch_id: number; quantity: number; price: number; cost: number }[] = [];
  // Lock medicines in a fixed order so two tills cannot deadlock.
  for (const item of [...input.items].sort((a, b) => a.medicine_id - b.medicine_id)) {
    const batches = await rows(
      `SELECT b.*, m.name FROM batches b JOIN medicines m ON m.id = b.medicine_id
        WHERE b.medicine_id = $1 AND ($2::int IS NULL OR b.id = $2) AND b.quantity > 0 AND b.expiry_date >= CURRENT_DATE AND m.is_active
        ORDER BY b.expiry_date, b.id FOR UPDATE OF b`,
      [item.medicine_id, item.batch_id ?? null],
      c,
    );
    let left = item.quantity;
    for (const batch of batches) {
      if (!left) break;
      const take = Math.min(left, batch.quantity);
      await c.query('UPDATE batches SET quantity = quantity - $1 WHERE id = $2', [take, batch.id]);
      lines.push({ medicine_id: item.medicine_id, batch_id: batch.id, quantity: take, price: item.unit_price ?? batch.selling_price, cost: batch.buying_price });
      left -= take;
    }
    if (left) {
      const m = await one('SELECT name FROM medicines WHERE id = $1', [item.medicine_id], c);
      fail(400, `Not enough stock of ${m?.name ?? 'that medicine'}: ${item.quantity - left} available`);
    }
  }

  const subtotal = lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
  if (input.discount > subtotal) fail(400, 'Discount is more than the subtotal');
  const total = subtotal - input.discount;

  if (input.method === 'credit') {
    if (!input.customerId) fail(400, 'Choose a customer for a credit sale');
    const customer = await one(`SELECT c.credit_limit, ${BALANCE} AS balance FROM customers c WHERE c.id = $1 AND c.is_active FOR UPDATE`, [input.customerId], c);
    if (!customer) fail(404, 'Customer not found');
    if (customer!.balance + total > customer!.credit_limit) fail(400, `Over credit limit. Owes ${customer!.balance} of ${customer!.credit_limit}.`);
  }

  const tendered = input.method === 'credit' ? 0 : (input.tendered ?? total);
  if (input.method === 'cash' && tendered < total) fail(400, 'Cash received is less than the total');

  const sale = await one(
    `INSERT INTO sales (receipt_no, cashier_id, subtotal, discount, total, payment_method, payment_ref, amount_tendered, change_due, customer_id)
     VALUES ('KJ-' || nextval('receipt_seq'), $1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [user.id, subtotal, input.discount, total, input.method, input.reference, tendered, input.method === 'cash' ? tendered - total : 0, input.customerId],
    c,
  );
  for (const l of lines) {
    await c.query('INSERT INTO sale_items (sale_id, medicine_id, batch_id, quantity, unit_price, buying_price, line_total) VALUES ($1,$2,$3,$4,$5,$6,$7)', [
      sale!.id, l.medicine_id, l.batch_id, l.quantity, l.price, l.cost, l.price * l.quantity,
    ]);
    await move(c, l.batch_id, l.medicine_id, 'sale', -l.quantity, 'POS sale', user.id, sale!.id);
  }
  await c.query('INSERT INTO sale_payments (sale_id, method, amount, reference) VALUES ($1,$2,$3,$4)', [sale!.id, input.method, total, input.reference]);
  return sale!.id;
}

export async function receiptOf(saleId: number): Promise<Record<string, any>> {
  const sale = await one(
    `SELECT s.*, u.name AS cashier_name, c.name AS customer_name FROM sales s JOIN users u ON u.id = s.cashier_id
      LEFT JOIN customers c ON c.id = s.customer_id WHERE s.id = $1`,
    [saleId],
  );
  if (!sale) return fail(404, 'Sale not found');
  const items = await rows(
    `SELECT m.name, m.strength, SUM(si.quantity)::int AS quantity, si.unit_price, SUM(si.line_total) AS line_total
       FROM sale_items si JOIN medicines m ON m.id = si.medicine_id WHERE si.sale_id = $1
      GROUP BY m.id, si.unit_price ORDER BY MIN(si.id)`,
    [saleId],
  );
  return { ...sale, items, payment: { method: sale.payment_method, amount_tendered: sale.amount_tendered, reference: sale.payment_ref } };
}

salesRouter.post('/', async (req, res) => {
  const b = parse(
    z.object({
      items: z.array(z.object({ medicine_id: id, batch_id: id.optional(), quantity: qty })).min(1, 'cart is empty'),
      payment: z.object({ method: z.union([method, z.literal('credit')]), reference: optional, amount_tendered: money.optional() }),
      discount: money.default(0),
      customer_id: optionalId.default(null),
    }),
    req.body,
  );
  // Prices always come from the database, never from the browser.
  const saleId = await tx((c) =>
    createSale(c, req.user, { items: b.items, method: b.payment.method, reference: b.payment.reference, discount: b.discount, tendered: b.payment.amount_tendered, customerId: b.customer_id }),
  );
  res.status(201).json({ receipt: await receiptOf(saleId) });
});

salesRouter.get('/', async (req, res) => {
  const from = req.query.from ? parse(date, req.query.from) : null;
  const to = req.query.to ? parse(date, req.query.to) : null;
  res.json({
    sales: await rows(
      `SELECT s.id, s.receipt_no, s.created_at, s.total, s.discount, s.payment_method, s.status, u.name AS cashier_name, c.name AS customer_name
         FROM sales s JOIN users u ON u.id = s.cashier_id LEFT JOIN customers c ON c.id = s.customer_id
        WHERE ($1::date IS NULL OR s.created_at::date >= $1) AND ($2::date IS NULL OR s.created_at::date <= $2)
          AND ($3::int IS NULL OR s.cashier_id = $3)
        ORDER BY s.id DESC LIMIT 500`,
      [from, to, req.user.role === 'cashier' ? req.user.id : null],
    ),
  });
});

salesRouter.get('/:id', async (req, res) => {
  const sale = await receiptOf(parse(id, req.params.id));
  if (req.user.role === 'cashier' && sale.cashier_id !== req.user.id) fail(403, 'You can only open your own sales');
  res.json(sale);
});

salesRouter.post('/:id/void', admin, async (req, res) => {
  const { reason } = parse(z.object({ reason: text }), req.body);
  await tx(async (c) => {
    const sale = await one('SELECT * FROM sales WHERE id = $1 FOR UPDATE', [parse(id, req.params.id)], c);
    if (!sale) fail(404, 'Sale not found');
    if (sale!.status === 'voided') fail(409, 'Sale is already voided');
    for (const item of await rows('SELECT * FROM sale_items WHERE sale_id = $1', [sale!.id], c)) {
      await c.query('UPDATE batches SET quantity = quantity + $1 WHERE id = $2', [item.quantity, item.batch_id]);
      await move(c, item.batch_id, item.medicine_id, 'void_return', item.quantity, reason, req.user.id, sale!.id);
    }
    await c.query("UPDATE sales SET status = 'voided', voided_at = NOW(), voided_by = $1, void_reason = $2 WHERE id = $3", [req.user.id, reason, sale!.id]);
    await c.query("UPDATE invoices SET status = 'unpaid', sale_id = NULL WHERE sale_id = $1", [sale!.id]);
  });
  res.json({ ok: true });
});

// ---- Invoices: stock leaves when the invoice is paid (or moved to the customer's credit) ----
invoicesRouter.use(staff);

invoicesRouter.get('/', async (_req, res) => {
  res.json(
    await rows(`SELECT i.*, c.name AS customer, c.phone AS customer_phone, s.receipt_no,
      (i.status = 'unpaid' AND i.due_date < CURRENT_DATE) AS overdue,
      (SELECT json_agg(json_build_object('name', m.name, 'strength', m.strength, 'quantity', x.quantity, 'unit_price', x.unit_price) ORDER BY x.id)
         FROM invoice_items x JOIN medicines m ON m.id = x.medicine_id WHERE x.invoice_id = i.id) AS items
      FROM invoices i JOIN customers c ON c.id = i.customer_id LEFT JOIN sales s ON s.id = i.sale_id ORDER BY i.id DESC LIMIT 300`),
  );
});

invoicesRouter.post('/', async (req, res) => {
  const b = parse(
    z.object({
      customer_id: id,
      due_date: date,
      note: optional,
      items: z.array(z.object({ medicine_id: id, quantity: qty, unit_price: money })).min(1, 'add at least one item'),
    }),
    req.body,
  );
  const total = b.items.reduce((sum, i) => sum + i.quantity * i.unit_price, 0);
  await tx(async (c) => {
    const inv = await one('INSERT INTO invoices (customer_id, due_date, note, total, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id', [b.customer_id, b.due_date, b.note, total, req.user.id], c);
    for (const i of b.items) await c.query('INSERT INTO invoice_items (invoice_id, medicine_id, quantity, unit_price) VALUES ($1,$2,$3,$4)', [inv!.id, i.medicine_id, i.quantity, i.unit_price]);
  });
  res.status(201).json({ ok: true });
});

async function unpaidInvoice(c: Db, invoiceId: number) {
  const inv = await one('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [invoiceId], c);
  if (!inv) return fail(404, 'Invoice not found');
  if (inv.status !== 'unpaid') fail(409, `Invoice is already ${inv.status}`);
  return inv;
}

invoicesRouter.post('/:id/pay', async (req, res) => {
  const b = parse(z.object({ method: z.union([method, z.literal('credit')]), reference: optional }), req.body);
  await tx(async (c) => {
    const inv = await unpaidInvoice(c, parse(id, req.params.id));
    const items = await rows('SELECT medicine_id, quantity, unit_price FROM invoice_items WHERE invoice_id = $1', [inv.id], c);
    const saleId = await createSale(c, req.user, { items: items as SaleInput['items'], method: b.method, reference: b.reference, discount: 0, customerId: inv.customer_id });
    await c.query("UPDATE invoices SET status = 'paid', sale_id = $1 WHERE id = $2", [saleId, inv.id]);
  });
  res.json({ ok: true });
});

invoicesRouter.post('/:id/cancel', async (req, res) => {
  await tx(async (c) => {
    const inv = await unpaidInvoice(c, parse(id, req.params.id));
    await c.query("UPDATE invoices SET status = 'cancelled' WHERE id = $1", [inv.id]);
  });
  res.json({ ok: true });
});

// ---- Customers & credit ----
const customerSchema = z.object({ name: text, phone: optional, address: optional, credit_limit: money.default(0) });

customersRouter.get('/', async (_req, res) => {
  res.json(
    await rows(`SELECT c.*, ${BALANCE} AS balance,
      COALESCE((SELECT SUM(total) FROM sales WHERE customer_id = c.id AND status = 'completed'), 0) AS spent,
      (SELECT MAX(created_at) FROM sales WHERE customer_id = c.id AND status = 'completed') AS last_visit
      FROM customers c WHERE c.is_active ORDER BY c.name`),
  );
});

customersRouter.get('/payments', async (_req, res) => {
  res.json(
    await rows(`SELECT p.*, c.name AS customer, u.name AS by_name FROM credit_payments p JOIN customers c ON c.id = p.customer_id
      JOIN users u ON u.id = p.created_by ORDER BY p.id DESC LIMIT 200`),
  );
});

// Only an admin decides how much credit a customer gets.
customersRouter.post('/', async (req, res) => {
  const b = parse(customerSchema, req.body);
  const limit = req.user.role === 'admin' ? b.credit_limit : 0;
  res.status(201).json(await one('INSERT INTO customers (name, phone, address, credit_limit) VALUES ($1,$2,$3,$4) RETURNING *', [b.name, b.phone, b.address, limit]));
});

customersRouter.put('/:id', async (req, res) => {
  const b = parse(customerSchema, req.body);
  await db.query('UPDATE customers SET name=$1, phone=$2, address=$3, credit_limit = CASE WHEN $4 THEN $5 ELSE credit_limit END WHERE id=$6', [
    b.name, b.phone, b.address, req.user.role === 'admin', b.credit_limit, parse(id, req.params.id),
  ]);
  res.json({ ok: true });
});

customersRouter.post('/:id/payments', async (req, res) => {
  const b = parse(z.object({ amount, method, reference: optional }), req.body);
  await tx(async (c) => {
    const customer = await one(`SELECT c.id, ${BALANCE} AS balance FROM customers c WHERE c.id = $1 FOR UPDATE`, [parse(id, req.params.id)], c);
    if (!customer) fail(404, 'Customer not found');
    if (b.amount > customer!.balance) fail(400, `Payment is more than the balance of ${customer!.balance}`);
    await c.query('INSERT INTO credit_payments (customer_id, amount, method, reference, created_by) VALUES ($1,$2,$3,$4,$5)', [customer!.id, b.amount, b.method, b.reference, req.user.id]);
  });
  res.status(201).json({ ok: true });
});
