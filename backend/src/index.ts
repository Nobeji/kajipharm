import 'dotenv/config';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import morgan from 'morgan';
import { one } from './db.js';
import { requireAuth } from './lib/auth.js';
import { HttpError } from './lib/http.js';
import { authRouter, staffRouter } from './routes/auth.js';
import { batchesRouter, medicinesRouter, purchasesRouter, stockRouter } from './routes/catalog.js';
import { customersRouter, invoicesRouter, salesRouter } from './routes/sales.js';
import { advancesRouter, budgetsRouter, expensesRouter, payeesRouter, recurringRouter, suppliersRouter } from './routes/finance.js';
import { reportsRouter, settingsRouter } from './routes/reports.js';

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'same-origin' });
  next();
});
app.use(express.json({ limit: '1mb' }));
app.use(morgan('tiny'));

app.get('/health', async (_req, res) => {
  await one('SELECT 1');
  res.json({ ok: true, service: 'kajipharm-api' });
});

app.use('/api/auth', authRouter);
const api = express.Router();
api.use(requireAuth);
for (const [path, router] of Object.entries({
  staff: staffRouter,
  medicines: medicinesRouter,
  batches: batchesRouter,
  stock: stockRouter,
  purchases: purchasesRouter,
  suppliers: suppliersRouter,
  sales: salesRouter,
  invoices: invoicesRouter,
  customers: customersRouter,
  payees: payeesRouter,
  expenses: expensesRouter,
  budgets: budgetsRouter,
  advances: advancesRouter,
  recurring: recurringRouter,
  reports: reportsRouter,
  settings: settingsRouter,
})) api.use(`/${path}`, router);
api.use((_req, res) => void res.status(404).json({ error: 'Not found' }));
app.use('/api', api);

// The built web app is served by the same server, so one address runs everything.
const web = fileURLToPath(new URL('../../web/dist/', import.meta.url));
if (existsSync(web)) {
  app.use(express.static(web));
  app.get('/{*path}', (_req, res) => res.sendFile('index.html', { root: web }));
}

app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message });
  if (err?.code === '23505') return void res.status(409).json({ error: 'That name, number or barcode is already in use' });
  if (err?.code === '23503') return void res.status(400).json({ error: 'A linked record does not exist' });
  if (err?.type === 'entity.parse.failed') return void res.status(400).json({ error: 'Invalid JSON' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

const port = Number(process.env.PORT || 4100);
const host = process.env.HOST || '127.0.0.1';
app.listen(port, host, (err?: Error) => {
  if (err) throw err;
  console.log(`KAJIPharm running on http://localhost:${port}`);
});
