import { useCallback, useEffect, useState } from 'react';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Calls the API. The session is an HttpOnly cookie, so no token is kept in the browser. */
export async function api<T = any>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> {
  const res = await fetch(`/api/${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new ApiError(0, 'Cannot reach the server. Check that it is running.');
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('auth/')) window.dispatchEvent(new Event('kj-signed-out'));
    throw new ApiError(res.status, data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

/** Loads a GET endpoint; reload() fetches it again after a change. A null path loads nothing. */
export function useApi<T = any>(path: string | null) {
  const [state, setState] = useState<{ path: string | null; data?: T; error?: string }>({ path });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    api<T>(path).then(
      (data) => live && setState({ path, data }),
      (e) => live && setState({ path, error: e.message }),
    );
    return () => {
      live = false;
    };
  }, [path, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const current = state.path === path ? state : undefined;
  return { data: current?.data, error: current?.error, reload };
}

export interface User {
  id: number;
  name: string;
  username: string;
  phone: string | null;
  role: 'admin' | 'pharmacist' | 'cashier';
}

export interface Batch {
  id: number;
  medicine_id: number;
  batch_number: string;
  expiry_date: string;
  buying_price: number | null;
  selling_price: number;
  quantity: number;
  expired: boolean;
}

export interface Medicine {
  id: number;
  name: string;
  generic_name: string | null;
  form: string | null;
  strength: string | null;
  barcode: string | null;
  category: string;
  unit: string;
  buying_price: number | null;
  selling_price: number;
  price: number;
  reorder_level: number;
  requires_prescription: boolean;
  total_quantity: number;
  sellable: number;
  batches: Batch[];
}

export interface Customer {
  id: number;
  name: string;
  phone: string | null;
  address: string | null;
  credit_limit: number;
  balance: number;
  spent: number;
  last_visit: string | null;
}

export interface Settings {
  name: string;
  address: string;
  phone: string;
  tin: string;
  receipt_footer: string;
  expiry_days: number;
}
