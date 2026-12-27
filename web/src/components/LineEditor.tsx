// Rows of medicines used by invoices and purchases.
import { useState } from 'react';
import { Alert, Button } from '@/components/kit';
import { t } from '@/lib/i18n';

export interface Column {
  name: string;
  label: string;
  type?: 'number' | 'text' | 'date';
}
export type Line = Record<string, string>;

const cell = 'mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand-500';

export function LineEditor({ options, columns, header, total, submitLabel, onPick, onSubmit, onClose }: {
  options: { value: number; label: string }[];
  columns: Column[];
  header: React.ReactNode;
  total: (lines: Line[]) => React.ReactNode;
  submitLabel: string;
  /** Values to prefill when a medicine is chosen. */
  onPick: (medicineId: number) => Line;
  onSubmit: (lines: Line[]) => Promise<unknown>;
  onClose: () => void;
}) {
  const [lines, setLines] = useState<Line[]>([{ medicine_id: '' }]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const patch = (i: number, values: Line) => setLines((l) => l.map((line, x) => (x === i ? { ...line, ...values } : line)));

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          await onSubmit(lines);
          onClose();
        } catch (err: any) {
          setError(err.message);
          setBusy(false);
        }
      }}
    >
      {header}
      {error && <Alert>{error}</Alert>}
      {lines.map((line, i) => (
        <div key={i} className="grid grid-cols-2 gap-2 rounded-2xl bg-[#f7f8fc] p-3 sm:grid-cols-6">
          <label className="col-span-2 text-xs text-muted sm:col-span-6">
            <span className="flex justify-between">
              {t("Medicine")}
              {lines.length > 1 && <button type="button" onClick={() => setLines(lines.filter((_, x) => x !== i))} className="font-medium text-red-600">{t("Remove")}</button>}
            </span>
            <select required value={line.medicine_id} onChange={(e) => patch(i, { medicine_id: e.target.value, ...onPick(Number(e.target.value)) })} className={cell}>
              <option value="">{t("Choose...")}</option>
              {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
          {columns.map((c) => (
            <label key={c.name} className={`text-xs text-muted ${columns.length > 3 ? 'sm:col-span-2 lg:col-span-1' : 'sm:col-span-3'}`}>
              {c.label}
              <input required type={c.type ?? 'text'} min={c.type === 'number' ? 0 : undefined} step={c.type === 'number' ? 'any' : undefined} value={line[c.name] ?? ''} onChange={(e) => patch(i, { [c.name]: e.target.value })} className={cell} />
            </label>
          ))}
        </div>
      ))}
      <Button variant="ghost" small onClick={() => setLines([...lines, { medicine_id: '' }])}>{t("+ Add line")}</Button>
      <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
        <div className="text-lg font-semibold text-ink">{total(lines)}</div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose}>{t("Cancel")}</Button>
          <Button type="submit" disabled={busy}>{busy ? t("Saving...") : submitLabel}</Button>
        </div>
      </div>
    </form>
  );
}
