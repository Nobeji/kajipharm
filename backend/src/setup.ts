// Creates the database if missing, applies pending migrations and creates the default admin.
import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { pool } from './db.js';

const sqlDir = fileURLToPath(new URL('../sql/', import.meta.url));

async function createDatabaseIfMissing() {
  const url = new URL(process.env.DATABASE_URL!);
  const name = url.pathname.slice(1);
  url.pathname = '/postgres';
  const admin = new pg.Client({ connectionString: url.toString() });
  await admin.connect();
  const found = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
  if (!found.rowCount) await admin.query(`CREATE DATABASE "${name.replace(/"/g, '""')}"`);
  await admin.end();
}

async function migrate() {
  await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())');
  const files = (await readdir(`${sqlDir}migrations`)).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    const done = await pool.query('SELECT 1 FROM schema_migrations WHERE name = $1', [file]);
    if (done.rowCount) continue;
    const sql = await readFile(`${sqlDir}migrations/${file}`, 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
      await client.query('COMMIT');
      console.log(`Applied ${file}`);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}

async function seed() {
  if (process.argv.includes('--sample')) {
    const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM medicines');
    if (rows[0].n === 0) {
      await pool.query(await readFile(`${sqlDir}sample-data.sql`, 'utf8'));
      console.log('Loaded sample medicines');
    }
  }
  const username = process.env.ADMIN_USERNAME || 'kajiadmin';
  const password = process.env.ADMIN_PASSWORD || 'kajipharm26';
  const exists = await pool.query('SELECT 1 FROM users WHERE LOWER(username) = LOWER($1)', [username]);
  if (exists.rowCount) return; // never overwrite a password that may have been changed
  await pool.query("INSERT INTO users (name, username, password_hash, role) VALUES ('Kaji Admin', $1, $2, 'admin')", [
    username,
    await bcrypt.hash(password, 12),
  ]);
  console.log(`Created admin user "${username}"`);
}

await createDatabaseIfMissing();
await migrate();
await seed();
await pool.end();
console.log('Database ready');
