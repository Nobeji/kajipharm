import * as SQLite from 'expo-sqlite';
import { api } from '../api/client';
import type { PaymentPayload, SaleLineInput } from '../types';

type PendingSale = {
  id: number;
  payload_json: string;
  created_at: string;
};

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb() {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync('kajipharm.db');
  }
  const db = await dbPromise;
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS pending_sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS medicine_cache (
      id INTEGER PRIMARY KEY,
      payload_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  return db;
}

export async function cacheMedicines(medicines: unknown[]) {
  const db = await getDb();
  await db.execAsync('DELETE FROM medicine_cache;');
  for (const m of medicines as any[]) {
    await db.runAsync(
      'INSERT OR REPLACE INTO medicine_cache (id, payload_json, updated_at) VALUES (?, ?, datetime(\'now\'))',
      [m.id, JSON.stringify(m)]
    );
  }
}

export async function getCachedMedicines<T = any>(): Promise<T[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ payload_json: string }>('SELECT payload_json FROM medicine_cache ORDER BY id');
  return rows.map((r) => JSON.parse(r.payload_json));
}

export async function enqueueSale(payload: { items: SaleLineInput[]; payment: PaymentPayload; discount?: number; note?: string }) {
  const db = await getDb();
  await db.runAsync('INSERT INTO pending_sales (payload_json) VALUES (?)', [JSON.stringify(payload)]);
}

export async function getPendingSales(): Promise<PendingSale[]> {
  const db = await getDb();
  return db.getAllAsync<PendingSale>('SELECT id, payload_json, created_at FROM pending_sales ORDER BY id ASC');
}

export async function removePendingSale(id: number) {
  const db = await getDb();
  await db.runAsync('DELETE FROM pending_sales WHERE id = ?', [id]);
}

export async function syncPendingSales(): Promise<{ synced: number; remaining: number; errors: string[] }> {
  const pending = await getPendingSales();
  let synced = 0;
  const errors: string[] = [];

  for (const row of pending) {
    try {
      const payload = JSON.parse(row.payload_json);
      await api.post('/api/sales', payload);
      await removePendingSale(row.id);
      synced += 1;
    } catch (e: any) {
      // Stop on first failure to preserve FIFO and avoid hammering when offline/conflict.
      errors.push(e?.message || 'Sync failed');
      break;
    }
  }

  const remaining = (await getPendingSales()).length;
  return { synced, remaining, errors };
}
