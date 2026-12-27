// UI components following the mkononi360 POS kit.
import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { t } from '@/lib/i18n';

export function Page({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-7xl space-y-6">{children}</div>;
}

export function PageHead({ title, sub, actions }: { title: string; sub?: string; actions?: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-3xl font-normal tracking-tight text-ink">{title}</h1>
        {sub && <p className="mt-1.5 text-sm text-muted">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </motion.div>
  );
}

export function Button({ variant = 'primary', small, className = '', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger'; small?: boolean }) {
  const styles = {
    primary: 'bg-brand-600 text-white shadow-[0_6px_18px_rgba(15,118,110,0.28)] hover:bg-brand-700',
    ghost: 'border border-line bg-white text-ink hover:border-brand-400 hover:text-brand-700',
    danger: 'border border-red-200 bg-white text-red-600 hover:bg-red-50',
  }[variant];
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${small ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-sm'} ${styles} ${className}`}
      {...props}
    />
  );
}

export function Panel({ title, action, children, className = '' }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-3xl border border-line bg-white p-5 sm:p-6 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-base font-medium tracking-tight text-ink">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stats({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>;
}

export function Stat({ label, value, hint, tone = 'plain' }: { label: string; value: string; hint?: React.ReactNode; tone?: 'plain' | 'brand' }) {
  return (
    <div className={`rounded-3xl p-5 ${tone === 'brand' ? 'blue-silk relative overflow-hidden text-white' : 'border border-line bg-white'}`}>
      <p className={`text-xs ${tone === 'brand' ? 'text-white/75' : 'text-muted'}`}>{label}</p>
      <p className="mt-2 text-2xl font-medium tracking-tight break-words sm:text-[26px]">{value}</p>
      {hint && <div className={`mt-1.5 text-xs ${tone === 'brand' ? 'text-white/80' : 'text-muted'}`}>{hint}</div>}
    </div>
  );
}

export function Badge({ tone, children }: { tone: 'green' | 'amber' | 'red' | 'blue' | 'gray'; children: React.ReactNode }) {
  const styles = {
    green: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    red: 'bg-red-50 text-red-600',
    blue: 'bg-brand-50 text-brand-700',
    gray: 'bg-[#f1f2f6] text-muted',
  }[tone];
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium ${styles}`}>{children}</span>;
}

export function Alert({ tone = 'error', children }: { tone?: 'error' | 'success' | 'warning'; children: React.ReactNode }) {
  const styles = { error: 'border-red-200 bg-red-50 text-red-700', success: 'border-emerald-200 bg-emerald-50 text-emerald-700', warning: 'border-amber-200 bg-amber-50 text-amber-800' }[tone];
  return (
    <div role="alert" className={`rounded-2xl border px-4 py-3 text-sm ${styles}`}>
      {children}
    </div>
  );
}

/** A table that scrolls sideways on small screens. Shows loading and empty states from `rows`. */
export function Table<T>({ head, rows, error, children, empty = t("Nothing here yet.") }: { head: string[]; rows: T[] | undefined; error?: string; children: (row: T, i: number) => React.ReactNode; empty?: string }) {
  if (error) return <Alert>{error}</Alert>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-sm [&_td]:py-3 [&_td]:pr-4 [&_td:last-child]:pr-0 [&_td:last-child]:text-right">
        <thead>
          <tr className="border-b border-line text-xs text-muted">
            {head.map((h, i) => (
              <th key={i} className={`pb-3 pr-4 font-medium last:pr-0 ${i === head.length - 1 ? 'text-right' : ''}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">{rows?.map(children)}</tbody>
      </table>
      {!rows?.length && <p className="py-10 text-center text-sm text-muted">{rows ? empty : t("Loading...")}</p>}
    </div>
  );
}

export function Modal({ open, title, onClose, children, wide = false }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const titleId = useId();
  // Each opening gets fresh content, even if the last one is still animating out.
  const opening = useRef(0);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current) opening.current += 1;
  wasOpen.current = open;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div key={opening.current} className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-ink/40 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className={`relative max-h-[92vh] w-full overflow-y-auto rounded-t-[28px] bg-white p-6 shadow-2xl sm:rounded-[28px] ${wide ? 'sm:max-w-3xl' : 'sm:max-w-md'}`}
          >
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 id={titleId} className="text-xl font-normal tracking-tight text-ink">{title}</h2>
              <button type="button" onClick={onClose} aria-label={t("Close")} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-[#f0fdfa] hover:text-ink">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const control = 'mt-1.5 w-full rounded-2xl border border-line bg-white px-4 py-3 text-sm text-ink outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100';

export function Field({ label, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block text-sm text-ink">
      {label}
      <input className={control} {...props} />
    </label>
  );
}

export function Select({ label, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className="block text-sm text-ink">
      {label}
      <select className={control} {...props}>
        {children}
      </select>
    </label>
  );
}

export interface FieldSpec {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'month' | 'password' | 'checkbox' | 'tel';
  options?: { value: string | number; label: string }[];
  suggestions?: string[];
  required?: boolean;
  half?: boolean;
  hint?: string;
}

export type FormValues = Record<string, any>;

/** A modal form. It is open while `initial` is not null; a failed save keeps it open and shows why. */
export function FormModal({ title, fields, initial, onClose, onSubmit, submitLabel = t("Save"), note, wide }: { title: string; fields: FieldSpec[]; initial: FormValues | null; onClose: () => void; onSubmit: (values: FormValues) => Promise<unknown>; submitLabel?: string; note?: React.ReactNode; wide?: boolean }) {
  return (
    <Modal open={initial !== null} title={title} onClose={onClose} wide={wide}>
      {initial && <Form fields={fields} initial={initial} onClose={onClose} onSubmit={onSubmit} submitLabel={submitLabel} note={note} />}
    </Modal>
  );
}

function Form({ fields, initial, onClose, onSubmit, submitLabel, note }: { fields: FieldSpec[]; initial: FormValues; onClose: () => void; onSubmit: (v: FormValues) => Promise<unknown>; submitLabel: string; note?: React.ReactNode }) {
  const [values, setValues] = useState<FormValues>(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const listId = useId();
  const set = (name: string, v: unknown) => setValues((s) => ({ ...s, [name]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onSubmit(values);
      onClose();
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {note && <div className="text-sm text-muted">{note}</div>}
      {error && <Alert>{error}</Alert>}
      <div className="grid grid-cols-2 gap-3">
        {fields.map((f) => (
          <div key={f.name} className={f.half ? 'col-span-2 sm:col-span-1' : 'col-span-2'}>
            {f.type === 'checkbox' ? (
              <label className="flex items-center gap-3 py-2 text-sm text-ink">
                <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={Boolean(values[f.name])} onChange={(e) => set(f.name, e.target.checked)} />
                {f.label}
              </label>
            ) : f.options ? (
              <Select label={f.label} required={f.required} value={values[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)}>
                <option value="">{f.required ? t("Choose...") : t("None")}</option>
                {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            ) : (
              <>
                <Field
                  label={f.label}
                  type={f.type ?? 'text'}
                  required={f.required}
                  step={f.type === 'number' ? 'any' : undefined}
                  min={f.type === 'number' ? 0 : undefined}
                  autoComplete={f.type === 'password' ? 'new-password' : 'off'}
                  list={f.suggestions ? `${listId}-${f.name}` : undefined}
                  value={values[f.name] ?? ''}
                  onChange={(e) => set(f.name, e.target.value)}
                />
                {f.suggestions && <datalist id={`${listId}-${f.name}`}>{f.suggestions.map((s) => <option key={s} value={s} />)}</datalist>}
              </>
            )}
            {f.hint && <p className="mt-1.5 text-xs text-muted">{f.hint}</p>}
          </div>
        ))}
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>{t("Cancel")}</Button>
        <Button type="submit" disabled={busy}>{busy ? t("Saving...") : submitLabel}</Button>
      </div>
    </form>
  );
}

export function Tabs<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="inline-flex max-w-full overflow-x-auto rounded-full border border-line bg-white p-1">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)} className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm transition ${value === o.value ? 'bg-brand-600 text-white' : 'text-muted hover:text-ink'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder = t("Search...") }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="w-full rounded-full border border-line bg-white px-4 py-2.5 text-sm outline-none focus:border-brand-500 sm:w-64" />;
}

/* Simple bar chart in brand blue; the last bar (latest) is highlighted */
export function BarChart({ data, format }: { data: { label: string; value: number }[]; format: (n: number) => string }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-muted">{t("No sales in this period.")}</p>;
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="flex h-48 items-end gap-1 sm:gap-2">
      {data.map((d, i) => {
        const last = i === data.length - 1;
        return (
          <div key={d.label + i} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
            <span className="pointer-events-none absolute -top-1 left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-[11px] text-white opacity-0 transition group-hover:opacity-100">
              {format(d.value)}
            </span>
            <div className="flex min-h-0 flex-1 flex-col justify-end">
              <motion.div initial={{ height: 0 }} animate={{ height: `${Math.max((d.value / max) * 100, 2)}%` }} transition={{ duration: 0.8, delay: i * 0.03, ease: [0.22, 1, 0.36, 1] }} className={`w-full rounded-t-lg ${last ? 'bg-brand-600' : 'bg-brand-200 group-hover:bg-brand-400'}`} />
            </div>
            <span className={`mt-2 truncate text-center text-[10px] ${last ? 'font-medium text-ink' : 'text-muted'}`}>{d.label}</span>
          </div>
        );
      })}
    </div>
  );
}

export function ShareBar({ parts }: { parts: { label: string; value: number }[] }) {
  if (!parts.length) return <p className="text-sm text-muted">{t("Nothing here yet.")}</p>;
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  const colors = ['bg-brand-600', 'bg-brand-400', 'bg-[#0d9488]', 'bg-leaf-500', 'bg-brand-200', 'bg-amber-400'];
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-[#f1f2f6]">
        {parts.map((p, i) => <div key={p.label} className={colors[i % colors.length]} style={{ width: `${(p.value / total) * 100}%` }} />)}
      </div>
      <ul className="mt-4 space-y-2">
        {parts.map((p, i) => (
          <li key={p.label} className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-muted">
              <span className={`h-2.5 w-2.5 rounded-full ${colors[i % colors.length]}`} />
              {p.label}
            </span>
            <span className="text-ink">{Math.round((p.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
