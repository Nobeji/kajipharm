// Dashboard, reports, accounting and pharmacy settings.
import { Router } from 'express';
import { z } from 'zod';
import { db, one, rows } from '../db.js';
import { admin } from '../lib/auth.js';
import { date, optional, parse, text } from '../lib/http.js';

export const reportsRouter = Router();
export const settingsRouter = Router();

const PROFIT = `(SELECT COALESCE(SUM((si.unit_price - si.buying_price) * si.quantity), 0) FROM sale_items si WHERE si.sale_id = s.id) - s.discount`;

reportsRouter.get('/dashboard', async (req, res) => {
  const isAdmin = req.user.role === 'admin';
  const own = req.user.role === 'cashier' ? req.user.id : null;
  const mine = `s.status = 'completed' AND ($1::int IS NULL OR s.cashier_id = $1)`;
  const settings = await one('SELECT expiry_days FROM settings');

  const [today, series, methods, top, low, expiring, recent, pending] = await Promise.all([
    one(
      `SELECT COALESCE(SUM(s.total) FILTER (WHERE s.created_at::date = CURRENT_DATE), 0) AS revenue,
         COUNT(*) FILTER (WHERE s.created_at::date = CURRENT_DATE)::int AS count,
         COALESCE(SUM(s.total) FILTER (WHERE s.created_at::date = CURRENT_DATE - 1), 0) AS yesterday,
         COALESCE(SUM(${PROFIT}) FILTER (WHERE s.created_at::date = CURRENT_DATE), 0) AS profit
       FROM sales s WHERE ${mine} AND s.created_at::date >= CURRENT_DATE - 1`,
      [own],
    ),
    rows(
      `SELECT d::date::text AS day, COALESCE(SUM(s.total), 0) AS value
         FROM generate_series(CURRENT_DATE - 13, CURRENT_DATE, INTERVAL '1 day') d
         LEFT JOIN sales s ON s.created_at::date = d::date AND ${mine}
        GROUP BY d ORDER BY d`,
      [own],
    ),
    rows(`SELECT s.payment_method AS method, SUM(s.total) AS value FROM sales s WHERE ${mine} AND s.created_at >= CURRENT_DATE - 29 GROUP BY 1 ORDER BY 2 DESC`, [own]),
    rows(
      `SELECT m.name, SUM(si.quantity)::int AS qty, SUM(si.line_total) AS revenue FROM sale_items si
         JOIN sales s ON s.id = si.sale_id JOIN medicines m ON m.id = si.medicine_id
        WHERE ${mine} AND s.created_at >= CURRENT_DATE - 29 GROUP BY m.id ORDER BY revenue DESC LIMIT 5`,
      [own],
    ),
    rows(`SELECT m.name, COALESCE(SUM(b.quantity) FILTER (WHERE b.expiry_date >= CURRENT_DATE), 0)::int AS on_hand, m.unit
      FROM medicines m LEFT JOIN batches b ON b.medicine_id = m.id WHERE m.is_active
      GROUP BY m.id HAVING COALESCE(SUM(b.quantity) FILTER (WHERE b.expiry_date >= CURRENT_DATE), 0) <= m.reorder_level ORDER BY 2 LIMIT 6`),
    rows(
      `SELECT m.name, b.batch_number, b.expiry_date, b.quantity, (b.expiry_date - CURRENT_DATE) AS days_left
         FROM batches b JOIN medicines m ON m.id = b.medicine_id
        WHERE b.quantity > 0 AND m.is_active AND b.expiry_date <= CURRENT_DATE + $1::int ORDER BY b.expiry_date LIMIT 6`,
      [settings!.expiry_days],
    ),
    rows(`SELECT s.id, s.receipt_no, s.created_at, s.total, s.payment_method FROM sales s WHERE ${mine} ORDER BY s.id DESC LIMIT 6`, [own]),
    one("SELECT COUNT(*)::int AS n FROM expenses WHERE status = 'pending'"),
  ]);

  res.json({
    today: { ...today, profit: isAdmin ? today!.profit : null },
    series,
    methods,
    top,
    low,
    expiring,
    recent,
    pending: isAdmin ? pending!.n : 0,
  });
});

const range = (q: Record<string, unknown>) => [parse(date, q.from), parse(date, q.to)];
const IN_RANGE = 's.status = \'completed\' AND s.created_at::date BETWEEN $1 AND $2';

reportsRouter.get('/summary', admin, async (req, res) => {
  const p = range(req.query);
  const [totals, days, products, cashiers, categories, methods, export_] = await Promise.all([
    one(`SELECT COALESCE(SUM(s.total), 0) AS revenue, COUNT(*)::int AS count, COALESCE(SUM(s.discount), 0) AS discount, COALESCE(SUM(${PROFIT}), 0) AS profit FROM sales s WHERE ${IN_RANGE}`, p),
    rows(`SELECT s.created_at::date::text AS day, SUM(s.total) AS value FROM sales s WHERE ${IN_RANGE} GROUP BY 1 ORDER BY 1`, p),
    rows(
      `SELECT m.name, SUM(si.quantity)::int AS qty, SUM(si.line_total) AS revenue, SUM((si.unit_price - si.buying_price) * si.quantity) AS profit
         FROM sale_items si JOIN sales s ON s.id = si.sale_id JOIN medicines m ON m.id = si.medicine_id
        WHERE ${IN_RANGE} GROUP BY m.id ORDER BY revenue DESC LIMIT 20`,
      p,
    ),
    rows(`SELECT u.name, COUNT(*)::int AS count, SUM(s.total) AS revenue FROM sales s JOIN users u ON u.id = s.cashier_id WHERE ${IN_RANGE} GROUP BY u.id ORDER BY revenue DESC`, p),
    rows(
      `SELECT m.category AS name, SUM(si.line_total) AS value FROM sale_items si JOIN sales s ON s.id = si.sale_id
         JOIN medicines m ON m.id = si.medicine_id WHERE ${IN_RANGE} GROUP BY 1 ORDER BY 2 DESC`,
      p,
    ),
    rows(`SELECT s.payment_method AS method, SUM(s.total) AS value FROM sales s WHERE ${IN_RANGE} GROUP BY 1 ORDER BY 2 DESC`, p),
    rows(
      `SELECT s.receipt_no, to_char(s.created_at, 'YYYY-MM-DD HH24:MI') AS date, u.name AS cashier, s.payment_method, s.subtotal, s.discount, s.total, ${PROFIT} AS profit
         FROM sales s JOIN users u ON u.id = s.cashier_id WHERE ${IN_RANGE} ORDER BY s.id`,
      p,
    ),
  ]);
  res.json({ totals, days, products, cashiers, categories, methods, sales: export_ });
});

reportsRouter.get('/accounting', admin, async (req, res) => {
  const p = range(req.query);
  const [sales, expenses, moneyIn, moneyOut, balances] = await Promise.all([
    one(
      `SELECT COALESCE(SUM(s.total), 0) AS revenue,
         COALESCE(SUM((SELECT SUM(si.buying_price * si.quantity) FROM sale_items si WHERE si.sale_id = s.id)), 0) AS cogs
       FROM sales s WHERE ${IN_RANGE}`,
      p,
    ),
    rows(`SELECT category AS name, SUM(amount) AS value FROM expenses WHERE status = 'approved' AND spent_on BETWEEN $1 AND $2 GROUP BY 1 ORDER BY 2 DESC`, p),
    rows(
      `SELECT method, SUM(amount) AS value FROM (
         SELECT s.payment_method AS method, s.total AS amount FROM sales s WHERE ${IN_RANGE} AND s.payment_method <> 'credit'
         UNION ALL SELECT method, amount FROM credit_payments WHERE created_at::date BETWEEN $1 AND $2) x
       GROUP BY 1 ORDER BY 2 DESC`,
      p,
    ),
    one(
      `SELECT (SELECT COALESCE(SUM(amount), 0) FROM expenses WHERE status = 'approved' AND spent_on BETWEEN $1 AND $2) AS expenses,
              (SELECT COALESCE(SUM(paid), 0) FROM purchases WHERE created_at::date BETWEEN $1 AND $2) AS purchases`,
      p,
    ),
    one(`SELECT
      (SELECT COALESCE(SUM(quantity * buying_price), 0) FROM batches WHERE expiry_date >= CURRENT_DATE) AS stock_value,
      (SELECT COALESCE(SUM(total), 0) FROM sales WHERE payment_method = 'credit' AND status = 'completed') - (SELECT COALESCE(SUM(amount), 0) FROM credit_payments) AS receivable,
      (SELECT COALESCE(SUM(total - paid), 0) FROM purchases) AS payable`),
  ]);
  res.json({ revenue: sales!.revenue, cogs: sales!.cogs, expenses, moneyIn, moneyOut, ...balances });
});

settingsRouter.get('/', async (_req, res) => {
  res.json(await one('SELECT name, address, phone, tin, receipt_footer, expiry_days FROM settings'));
});

settingsRouter.put('/', admin, async (req, res) => {
  const b = parse(
    z.object({ name: text, address: optional, phone: optional, tin: optional, receipt_footer: optional, expiry_days: z.coerce.number().int().min(1).max(730) }),
    req.body,
  );
  await db.query('UPDATE settings SET name=$1, address=$2, phone=$3, tin=$4, receipt_footer=$5, expiry_days=$6', [
    b.name, b.address ?? '', b.phone ?? '', b.tin ?? '', b.receipt_footer ?? '', b.expiry_days,
  ]);
  res.json({ ok: true });
});
