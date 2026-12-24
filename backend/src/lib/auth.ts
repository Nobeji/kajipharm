import { createHash, randomBytes } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db, one } from '../db.js';
import { fail } from './http.js';

export type Role = 'admin' | 'pharmacist' | 'cashier';
export interface SessionUser {
  id: number;
  name: string;
  username: string;
  phone: string | null;
  role: Role;
}

declare global {
  namespace Express {
    interface Request {
      user: SessionUser;
    }
  }
}

export const COOKIE = 'kj_session';
const HOURS = 12;
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const cookieOptions = () => ({ httpOnly: true, sameSite: 'strict' as const, secure: process.env.COOKIE_SECURE === 'true', path: '/' });

export function readToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (auth?.startsWith('Bearer ')) return auth.slice(7);
  const match = req.headers.cookie?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]+)`));
  return match ? match[1] : null;
}

export async function startSession(res: Response, userId: number) {
  const token = randomBytes(32).toString('hex');
  await db.query('DELETE FROM sessions WHERE expires_at < NOW()');
  await db.query(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, NOW() + INTERVAL '${HOURS} hours')`, [hashToken(token), userId]);
  res.cookie(COOKIE, token, { ...cookieOptions(), maxAge: HOURS * 3600_000 });
  return token;
}

export async function endSession(req: Request, res: Response) {
  const token = readToken(req);
  if (token) await db.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
  res.clearCookie(COOKIE, cookieOptions());
}

/** Ends every session of a user, optionally keeping the current one. */
export async function revokeSessions(userId: number, keep?: Request) {
  const token = keep ? readToken(keep) : null;
  await db.query('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [userId, token ? hashToken(token) : '']);
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = readToken(req);
  const user = token
    ? await one(
        `SELECT u.id, u.name, u.username, u.phone, u.role FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE s.token_hash = $1 AND s.expires_at > NOW() AND u.is_active`,
        [hashToken(token)],
      )
    : undefined;
  if (!user) fail(401, 'Please sign in');
  req.user = user as SessionUser;
  next();
}

export const allow =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!roles.includes(req.user.role)) fail(403, 'You do not have permission to do that');
    next();
  };

export const admin = allow('admin');
export const staff = allow('admin', 'pharmacist');
