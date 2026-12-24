import 'dotenv/config';
import pg from 'pg';

// DATE stays a plain YYYY-MM-DD string (no timezone shifting); NUMERIC and BIGINT become numbers.
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1700, Number);
pg.types.setTypeParser(20, Number);

export const TIMEZONE = 'Africa/Dar_es_Salaam';

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  options: `-c timezone=${TIMEZONE}`,
});

export type Row = Record<string, any>;
export type Db = { query: (text: string, params?: unknown[]) => Promise<{ rows: Row[]; rowCount: number | null }> };

export const db: Db = pool;
export const rows = async (text: string, params?: unknown[], c: Db = db) => (await c.query(text, params)).rows;
export const one = async (text: string, params?: unknown[], c: Db = db): Promise<Row | undefined> => (await c.query(text, params)).rows[0];

export async function tx<T>(fn: (c: Db) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
