import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db, one, rows } from '../db.js';
import { admin, endSession, requireAuth, revokeSessions, startSession } from '../lib/auth.js';
import { fail, id, optional, parse, text } from '../lib/http.js';

export const authRouter = Router();
export const staffRouter = Router();

const MAX_ATTEMPTS = 5;
const DUMMY_HASH = bcrypt.hashSync('no-such-user', 12);
const password = z.string().min(8, 'must be at least 8 characters').max(72);

authRouter.post('/login', async (req, res) => {
  const body = parse(z.object({ username: z.string().trim().min(1).max(100).optional(), phone: z.string().trim().max(100).optional(), password: z.string().min(1).max(200) }), req.body);
  const login = body.username || body.phone || fail(400, 'Username is required');
  const user = await one('SELECT * FROM users WHERE LOWER(username) = LOWER($1)', [login]);
  if (user?.locked_until && new Date(user.locked_until) > new Date()) fail(429, 'Too many failed attempts. Try again in 15 minutes.');
  const ok = await bcrypt.compare(body.password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !ok || !user.is_active) {
    if (user && !ok) {
      await db.query(
        `UPDATE users SET failed_attempts = CASE WHEN failed_attempts + 1 >= $2 THEN 0 ELSE failed_attempts + 1 END,
           locked_until = CASE WHEN failed_attempts + 1 >= $2 THEN NOW() + INTERVAL '15 minutes' END WHERE id = $1`,
        [user.id, MAX_ATTEMPTS],
      );
    }
    fail(401, 'Wrong username or password');
  }
  await db.query('UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login_at = NOW() WHERE id = $1', [user!.id]);
  const token = await startSession(res, user!.id);
  res.json({ token, user: { id: user!.id, name: user!.name, username: user!.username, phone: user!.phone, role: user!.role } });
});

authRouter.post('/logout', async (req, res) => {
  await endSession(req, res);
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

authRouter.post('/password', requireAuth, async (req, res) => {
  const body = parse(z.object({ current: z.string().min(1), next: password }), req.body);
  const user = await one('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (!(await bcrypt.compare(body.current, user!.password_hash))) fail(400, 'Current password is wrong');
  await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [await bcrypt.hash(body.next, 12), req.user.id]);
  await revokeSessions(req.user.id, req);
  res.json({ ok: true });
});

// ---- Staff (admin only) ----
staffRouter.use(admin);

const staffSchema = z.object({
  name: text,
  username: z.string().trim().min(3, 'must be at least 3 characters').max(50).regex(/^[\w.-]+$/, 'letters, numbers, dot, dash or underscore only'),
  phone: optional,
  role: z.enum(['admin', 'pharmacist', 'cashier']),
  password: z.union([password, z.literal('')]).optional(),
  is_active: z.coerce.boolean().default(true),
});

staffRouter.get('/', async (_req, res) => {
  res.json(
    await rows(`SELECT u.id, u.name, u.username, u.phone, u.role, u.is_active, u.last_login_at,
      COALESCE((SELECT SUM(total) FROM sales s WHERE s.cashier_id = u.id AND s.status = 'completed' AND s.created_at >= date_trunc('month', NOW())), 0) AS month_sales
      FROM users u ORDER BY u.is_active DESC, u.name`),
  );
});

staffRouter.post('/', async (req, res) => {
  const b = parse(staffSchema, req.body);
  if (!b.password) fail(400, 'password: is required');
  const row = await one('INSERT INTO users (name, username, phone, role, password_hash, is_active) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id', [
    b.name, b.username, b.phone, b.role, await bcrypt.hash(b.password!, 12), b.is_active,
  ]);
  res.status(201).json(row);
});

staffRouter.put('/:id', async (req, res) => {
  const userId = parse(id, req.params.id);
  const b = parse(staffSchema, req.body);
  if (userId === req.user.id && (b.role !== 'admin' || !b.is_active)) fail(400, 'You cannot demote or disable your own account');
  const r = await db.query('UPDATE users SET name=$1, username=$2, phone=$3, role=$4, is_active=$5, failed_attempts=0, locked_until=NULL WHERE id=$6', [
    b.name, b.username, b.phone, b.role, b.is_active, userId,
  ]);
  if (!r.rowCount) fail(404, 'User not found');
  if (b.password) await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [await bcrypt.hash(b.password, 12), userId]);
  if (b.password || !b.is_active) await revokeSessions(userId, userId === req.user.id ? req : undefined);
  res.json({ ok: true });
});
