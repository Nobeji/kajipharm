// Medicines, batches, stock movements, stock counts and purchases.
import { Router } from 'express';
import { z } from 'zod';
import { db, one, rows, tx, type Db } from '../db.js';
import { admin, staff } from '../lib/auth.js';
import { count, date, fail, id, money, optional, parse, qty, text } from '../lib/http.js';

export const medicinesRouter = Router();
export const batchesRouter = Router();
export const stockRouter = Router();
export const purchasesRouter = Router();

const medicineSchema = z.object({
  name: text,
  generic_name: optional,
  form: optional,
  strength: optional,
  barcode: optional,
  category: z.string().trim().max(100).default('General').transform((v) => v || 'General'),
  unit: z.string().trim().max(30).default('piece').transform((v) => v || 'piece'),
  buying_price: money.default(0),
  selling_price: money.default(0),
  reorder_level: count.default(10),
  requires_prescription: z.coerce.boolean().default(false),
});
const MEDICINE_COLUMNS = Object.keys(medicineSchema.shape) as (keyof z.infer<typeof medicineSchema>)[];

medicinesRouter.get('/', async (req, res) => {
  const canSeeCost = req.user.role !== 'cashier';
  const search = String(req.query.search ?? '').trim();
  const list = await rows(
    `SELECT m.*,
       COALESCE(json_agg(json_build_object('id', b.id, 'medicine_id', b.medicine_id, 'batch_number', b.batch_number,
         'expiry_date', b.expiry_date, 'buying_price', CASE WHEN $1 THEN b.buying_price END, 'selling_price', b.selling_price,
         'quantity', b.quantity, 'expired', b.expiry_date < CURRENT_DATE) ORDER BY b.expiry_date, b.id) FILTER (WHERE b.id IS NOT NULL), '[]') AS batches,
       COALESCE(SUM(b.quantity), 0)::int AS total_quantity,
       COALESCE(SUM(b.quantity) FILTER (WHERE b.expiry_date >= CURRENT_DATE), 0)::int AS sellable
     FROM medicines m LEFT JOIN batches b ON b.medicine_id = m.id
     WHERE m.is_active AND ($2 = '' OR m.name ILIKE '%' || $2 || '%' OR m.generic_name ILIKE '%' || $2 || '%' OR m.barcode = $2)
     GROUP BY m.id ORDER BY m.name`,
    [canSeeCost, search],
  );
  if (!canSeeCost) for (const m of list) m.buying_price = null;
  // The price the till charges is that of the batch sold first (earliest expiry, not expired).
  for (const m of list) m.price = m.batches.find((b: any) => !b.expired && b.quantity > 0)?.selling_price ?? m.selling_price;
  res.json({ medicines: list });
});

medicinesRouter.post('/', staff, async (req, res) => {
  const b = parse(medicineSchema, req.body);
  const row = await one(
    `INSERT INTO medicines (${MEDICINE_COLUMNS.join(',')}) VALUES (${MEDICINE_COLUMNS.map((_, i) => `$${i + 1}`).join(',')}) RETURNING *`,
    MEDICINE_COLUMNS.map((c) => b[c]),
  );
  res.status(201).json({ medicine: row });
});

medicinesRouter.put('/:id', staff, async (req, res) => {
  const b = parse(medicineSchema, req.body);
  await tx(async (c) => {
    const r = await c.query(
      `UPDATE medicines SET ${MEDICINE_COLUMNS.map((k, i) => `${k}=$${i + 1}`).join(',')}, updated_at=NOW() WHERE id=$${MEDICINE_COLUMNS.length + 1}`,
      [...MEDICINE_COLUMNS.map((k) => b[k]), parse(id, req.params.id)],
    );
    if (!r.rowCount) fail(404, 'Medicine not found');
    // A new selling price applies to the stock already on the shelf.
    if (b.selling_price > 0) await c.query('UPDATE batches SET selling_price=$1 WHERE medicine_id=$2 AND quantity > 0', [b.selling_price, Number(req.params.id)]);
  });
  res.json({ ok: true });
});

medicinesRouter.delete('/:id', admin, async (req, res) => {
  await db.query('UPDATE medicines SET is_active = FALSE, barcode = NULL, updated_at = NOW() WHERE id = $1', [parse(id, req.params.id)]);
  res.json({ ok: true });
});

export async function move(c: Db, batchId: number, medicineId: number, type: string, delta: number, reason: string | null, userId: number, ref: number | null = null) {
  await c.query('INSERT INTO stock_movements (batch_id, medicine_id, type, quantity_delta, reason, reference_id, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7)', [
    batchId, medicineId, type, delta, reason, ref, userId,
  ]);
}

const batchSchema = z.object({
  medicine_id: id,
  batch_number: text,
  expiry_date: date,
  buying_price: money.default(0),
  selling_price: money,
  quantity: count,
});

/** Adds stock to a batch, creating the batch when the number is new for that medicine. */
async function receive(c: Db, b: z.infer<typeof batchSchema>, type: 'restock' | 'purchase', userId: number, ref: number | null) {
  const existing = await one('SELECT * FROM batches WHERE medicine_id=$1 AND batch_number=$2 FOR UPDATE', [b.medicine_id, b.batch_number], c);
  if (existing && existing.expiry_date !== b.expiry_date) fail(409, `Batch ${b.batch_number} already exists with expiry ${existing.expiry_date}`);
  const batch = await one(
    `INSERT INTO batches (medicine_id, batch_number, expiry_date, buying_price, selling_price, quantity) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (medicine_id, batch_number) DO UPDATE SET quantity = batches.quantity + EXCLUDED.quantity,
       buying_price = EXCLUDED.buying_price, selling_price = EXCLUDED.selling_price RETURNING *`,
    [b.medicine_id, b.batch_number, b.expiry_date, b.buying_price, b.selling_price, b.quantity],
    c,
  );
  await c.query('UPDATE medicines SET buying_price=$1, selling_price=$2, updated_at=NOW() WHERE id=$3', [b.buying_price, b.selling_price, b.medicine_id]);
  await move(c, batch!.id, b.medicine_id, type, b.quantity, type === 'purchase' ? 'Goods received' : 'Stock added', userId, ref);
  return batch!;
}

batchesRouter.post('/', staff, async (req, res) => {
  const b = parse(batchSchema, req.body);
  res.status(201).json({ batch: await tx((c) => receive(c, b, 'restock', req.user.id, null)) });
});

batchesRouter.post('/:id/adjust', staff, async (req, res) => {
  const b = parse(z.object({ delta: z.coerce.number().int().refine((n) => n !== 0, 'cannot be 0'), reason: text, write_off: z.boolean().default(false) }), req.body);
  await tx(async (c) => {
    const batch = await one('SELECT * FROM batches WHERE id=$1 FOR UPDATE', [parse(id, req.params.id)], c);
    if (!batch) fail(404, 'Batch not found');
    if (batch!.quantity + b.delta < 0) fail(400, `Only ${batch!.quantity} in this batch`);
    await c.query('UPDATE batches SET quantity = quantity + $1 WHERE id = $2', [b.delta, batch!.id]);
    await move(c, batch!.id, batch!.medicine_id, b.write_off ? 'write_off' : 'adjustment', b.delta, b.reason, req.user.id);
  });
  res.json({ ok: true });
});

stockRouter.get('/movements', async (_req, res) => {
  res.json(
    await rows(`SELECT sm.id, sm.created_at, sm.type, sm.quantity_delta, sm.reason, m.name AS medicine, b.batch_number, u.name AS by_name
      FROM stock_movements sm JOIN medicines m ON m.id = sm.medicine_id JOIN batches b ON b.id = sm.batch_id
      LEFT JOIN users u ON u.id = sm.created_by ORDER BY sm.id DESC LIMIT 300`),
  );
});

stockRouter.get('/counts', async (_req, res) => {
  res.json(
    await rows(`SELECT sc.id, sc.created_at, sc.note, u.name AS by_name, COUNT(i.id)::int AS lines,
      COALESCE(SUM(i.counted - i.expected), 0)::int AS difference, COALESCE(SUM((i.counted - i.expected) * b.buying_price), 0) AS value
      FROM stock_counts sc JOIN users u ON u.id = sc.created_by
      LEFT JOIN stock_count_items i ON i.count_id = sc.id LEFT JOIN batches b ON b.id = i.batch_id
      GROUP BY sc.id, u.name ORDER BY sc.id DESC LIMIT 100`),
  );
});

stockRouter.post('/counts', staff, async (req, res) => {
  // `expected` is what the counter saw on screen: the difference is applied to current stock, so sales made meanwhile are kept.
  const b = parse(z.object({ note: optional, lines: z.array(z.object({ batch_id: id, expected: count, counted: count })).min(1, 'count at least one batch') }), req.body);
  await tx(async (c) => {
    const sc = await one('INSERT INTO stock_counts (note, created_by) VALUES ($1,$2) RETURNING id', [b.note, req.user.id], c);
    for (const line of b.lines) {
      const batch = await one('SELECT * FROM batches WHERE id=$1 FOR UPDATE', [line.batch_id], c);
      if (!batch) fail(404, 'Batch not found');
      const delta = line.counted - line.expected;
      await c.query('INSERT INTO stock_count_items (count_id, batch_id, expected, counted) VALUES ($1,$2,$3,$4)', [sc!.id, line.batch_id, line.expected, line.counted]);
      if (!delta) continue;
      if (batch!.quantity + delta < 0) fail(409, 'Stock changed while counting. Count that batch again.');
      await c.query('UPDATE batches SET quantity = quantity + $1 WHERE id = $2', [delta, batch!.id]);
      await move(c, batch!.id, batch!.medicine_id, 'count', delta, b.note ?? 'Stock count', req.user.id, sc!.id);
    }
  });
  res.status(201).json({ ok: true });
});

// ---- Purchases (goods received from suppliers) ----
purchasesRouter.use(staff);

purchasesRouter.get('/', async (_req, res) => {
  res.json(
    await rows(`SELECT p.*, s.name AS supplier, u.name AS by_name,
      (SELECT json_agg(json_build_object('name', m.name, 'quantity', i.quantity, 'buying_price', i.buying_price, 'batch_number', b.batch_number))
         FROM purchase_items i JOIN medicines m ON m.id = i.medicine_id LEFT JOIN batches b ON b.id = i.batch_id WHERE i.purchase_id = p.id) AS items
      FROM purchases p JOIN suppliers s ON s.id = p.supplier_id JOIN users u ON u.id = p.created_by ORDER BY p.id DESC LIMIT 200`),
  );
});

purchasesRouter.post('/', async (req, res) => {
  const b = parse(
    z.object({
      supplier_id: id,
      invoice_ref: optional,
      paid: money.default(0),
      items: z.array(batchSchema.extend({ quantity: qty })).min(1, 'add at least one item'),
    }),
    req.body,
  );
  const total = b.items.reduce((sum, i) => sum + i.quantity * i.buying_price, 0);
  if (b.paid > total) fail(400, 'Amount paid is more than the purchase total');
  await tx(async (c) => {
    const p = await one('INSERT INTO purchases (supplier_id, invoice_ref, total, paid, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id', [
      b.supplier_id, b.invoice_ref, total, b.paid, req.user.id,
    ], c);
    for (const item of b.items) {
      const batch = await receive(c, item, 'purchase', req.user.id, p!.id);
      await c.query('INSERT INTO purchase_items (purchase_id, medicine_id, batch_id, quantity, buying_price, selling_price) VALUES ($1,$2,$3,$4,$5,$6)', [
        p!.id, item.medicine_id, batch.id, item.quantity, item.buying_price, item.selling_price,
      ]);
    }
  });
  res.status(201).json({ ok: true });
});

purchasesRouter.post('/:id/pay', async (req, res) => {
  const b = parse(z.object({ amount: z.coerce.number().positive() }), req.body);
  const r = await db.query('UPDATE purchases SET paid = paid + $1 WHERE id = $2 AND paid + $1 <= total', [b.amount, parse(id, req.params.id)]);
  if (!r.rowCount) fail(400, 'Payment is more than the balance');
  res.json({ ok: true });
});
