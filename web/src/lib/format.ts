const TZ = 'Africa/Dar_es_Salaam';

export const num = (n: number) => Math.round(n || 0).toLocaleString('en-US');
export const tzs = (n: number) => `TZS ${num(n)}`;
export const dateTime = (v: string) => new Date(v).toLocaleString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
/** Formats a date (YYYY-MM-DD) or timestamp. */
export const day = (v: string) =>
  new Date(v.length === 10 ? `${v}T12:00:00Z` : v).toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' });
/** Today in Dar es Salaam as YYYY-MM-DD, optionally shifted by days. */
export const isoDay = (offset = 0) => new Date(Date.now() + offset * 86400_000).toLocaleDateString('en-CA', { timeZone: TZ });
export const thisMonth = () => isoDay().slice(0, 7);

export const METHOD_LABEL: Record<string, string> = {
  cash: 'Cash',
  mpesa: 'M-Pesa',
  mixx: 'Mixx by Yas',
  airtel: 'Airtel Money',
  bank: 'Bank',
  insurance: 'Insurance',
  credit: 'Credit',
};
export const PAY_METHODS = ['cash', 'mpesa', 'mixx', 'airtel', 'bank', 'insurance'];
export const EXPENSE_CATEGORIES = ['Rent', 'Salaries', 'Utilities', 'Transport', 'Supplies', 'Licences & fees', 'Maintenance', 'Marketing', 'Other'];

export function downloadCsv(name: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  // Cells starting with = + - @ are prefixed so spreadsheets do not run them as formulas.
  const cell = (v: unknown) => {
    const s = String(v ?? '');
    return `"${(typeof v === 'string' && /^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  };
  const keys = Object.keys(rows[0]);
  const csv = [keys.join(','), ...rows.map((r) => keys.map((k) => cell(r[k])).join(','))].join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
