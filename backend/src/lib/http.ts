import { z } from 'zod';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
export const fail = (status: number, message: string): never => {
  throw new HttpError(status, message);
};

export function parse<S extends z.ZodTypeAny>(schema: S, data: unknown): z.output<S> {
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  const issue = r.error.issues[0];
  // Read like a sentence: "Name is required", not "name: is required".
  const field = String(issue.path.at(-1) ?? 'input').replace(/_/g, ' ');
  const label = field.charAt(0).toUpperCase() + field.slice(1);
  return fail(400, /^(is|must) /.test(issue.message) ? `${label} ${issue.message}` : `${label}: ${issue.message}`);
}

// Shared field types
export const text = z.string().trim().min(1, 'is required').max(200);
export const optional = z.string().trim().max(500).nullish().transform((v) => v || null);
export const money = z.coerce.number().min(0).max(1_000_000_000);
export const amount = z.coerce.number().positive('must be more than 0').max(1_000_000_000);
export const count = z.coerce.number().int().min(0).max(1_000_000);
export const qty = z.coerce.number().int().positive('must be more than 0').max(1_000_000);
export const id = z.coerce.number().int().positive('is required');
export const optionalId = z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().int().positive().nullable());
export const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a date');
export const month = z.string().regex(/^\d{4}-\d{2}$/, 'must be a month');
export const method = z.enum(['cash', 'mpesa', 'mixx', 'airtel', 'bank', 'insurance']);
