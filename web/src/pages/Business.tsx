// Staff, settings and the how-to page.
import { useState } from 'react';
import { useSession } from '@/App';
import { Alert, Badge, Button, Field, FormModal, Page, PageHead, Panel, Table } from '@/components/kit';
import { api, useApi } from '@/lib/api';
import { dateTime, tzs } from '@/lib/format';
import { t } from '@/lib/i18n';

export function Staff() {
  const { data, error, reload } = useApi<any[]>('staff');
  const [editing, setEditing] = useState<Record<string, any> | null>(null);

  return (
    <Page>
      <PageHead title={t("Staff")} sub={t("Who can sign in and what they can do")} actions={<Button onClick={() => setEditing({ role: 'cashier', is_active: true })}>{t("Add staff")}</Button>} />
      <Panel>
        <Table head={[t("Name"), t("Username"), t("Role"), t("Status"), t("Last sign in"), t("Sales this month"), '']} rows={data} error={error}>
          {(u) => (
            <tr key={u.id}>
              <td className="font-medium text-ink">{u.name}<p className="text-xs font-normal text-muted">{u.phone}</p></td>
              <td className="text-muted">{u.username}</td>
              <td><Badge tone={u.role === 'admin' ? 'blue' : u.role === 'pharmacist' ? 'green' : 'gray'}>{u.role}</Badge></td>
              <td><Badge tone={u.is_active ? 'green' : 'red'}>{u.is_active ? t("Active") : t("Disabled")}</Badge></td>
              <td className="text-muted">{u.last_login_at ? dateTime(u.last_login_at) : t("Never")}</td>
              <td className="text-ink">{tzs(u.month_sales)}</td>
              <td><Button small variant="ghost" onClick={() => setEditing({ ...u, password: '' })}>{t("Edit")}</Button></td>
            </tr>
          )}
        </Table>
      </Panel>
      <Panel title={t("Roles")}>
        <ul className="space-y-2 text-sm text-muted">
          <li><b className="text-ink">{t("Admin")}</b> {t("does everything, including voids, approvals, reports and staff.")}</li>
          <li><b className="text-ink">{t("Pharmacist")}</b> {t("sells and manages medicines, stock, purchases and invoices.")}</li>
          <li><b className="text-ink">{t("Cashier")}</b> {t("sells, takes credit payments and records expenses. Buying prices and profit are hidden.")}</li>
        </ul>
      </Panel>
      <FormModal
        title={editing?.id ? t("Edit staff") : t("Add staff")}
        initial={editing}
        onClose={() => setEditing(null)}
        fields={[
          { name: 'name', label: t("Full name"), required: true },
          { name: 'username', label: t("Username"), required: true, half: true },
          { name: 'phone', label: t("Phone"), type: 'tel', half: true },
          { name: 'role', label: t("Role"), required: true, options: [{ value: 'admin', label: t("Admin") }, { value: 'pharmacist', label: t("Pharmacist") }, { value: 'cashier', label: t("Cashier") }] },
          { name: 'password', label: editing?.id ? t("New password") : t("Password"), type: 'password', required: !editing?.id, hint: editing?.id ? t("Leave empty to keep the current one") : t('At least 8 characters') },
          { name: 'is_active', label: t("Can sign in"), type: 'checkbox' },
        ]}
        onSubmit={async (v) => {
          await api(v.id ? `staff/${v.id}` : 'staff', v, v.id ? 'PUT' : 'POST');
          reload();
        }}
      />
    </Page>
  );
}

export function SettingsPage() {
  const { user, settings, reloadSettings } = useSession();
  return (
    <Page>
      <PageHead title={t("Settings")} sub={t("Your pharmacy and your account")} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {user.role === 'admin' && <PharmacyForm key={JSON.stringify(settings)} initial={settings} onSaved={reloadSettings} />}
        <PasswordForm />
      </div>
    </Page>
  );
}

function useSave(action: () => Promise<unknown>, done: string) {
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    try {
      await action();
      setMessage({ tone: 'success', text: done });
    } catch (err: any) {
      setMessage({ tone: 'error', text: err.message });
    }
  };
  return { submit, alert: message && <Alert tone={message.tone}>{message.text}</Alert> };
}

function PharmacyForm({ initial, onSaved }: { initial: object; onSaved: () => void }) {
  const [v, setV] = useState<Record<string, any>>(initial);
  const { submit, alert } = useSave(async () => {
    await api('settings', v, 'PUT');
    onSaved();
  }, t("Saved."));
  const field = (name: string, label: string, type = 'text') => <Field label={label} type={type} value={v[name] ?? ''} onChange={(e) => setV({ ...v, [name]: e.target.value })} />;
  return (
    <Panel title={t("Pharmacy")}>
      <form onSubmit={submit} className="space-y-4">
        {alert}
        {field('name', t("Name"))}
        {field('address', t("Address"))}
        {field('phone', t("Phone"), 'tel')}
        {field('tin', t("TIN"))}
        {field('receipt_footer', t("Receipt footer"))}
        {field('expiry_days', t("Warn about expiry this many days ahead"), 'number')}
        <Button type="submit">{t("Save")}</Button>
      </form>
    </Panel>
  );
}

function PasswordForm() {
  const empty = { current: '', next: '', again: '' };
  const [v, setV] = useState(empty);
  const { submit, alert } = useSave(async () => {
    if (v.next !== v.again) throw new Error(t("The new passwords do not match"));
    await api('auth/password', v);
    setV(empty);
  }, t("Password changed. Other devices were signed out."));
  const field = (name: keyof typeof empty, label: string) => <Field label={label} type="password" required autoComplete={name === 'current' ? 'current-password' : 'new-password'} value={v[name]} onChange={(e) => setV({ ...v, [name]: e.target.value })} />;
  return (
    <Panel title={t("Change your password")}>
      <form onSubmit={submit} className="space-y-4">
        {alert}
        {field('current', t("Current password"))}
        {field('next', t("New password"))}
        {field('again', t("Repeat new password"))}
        <Button type="submit">{t("Change password")}</Button>
      </form>
    </Panel>
  );
}

const STEPS = [
  [t("Add your medicines"), t("Open Medicines and add each product with its price, barcode and reorder level.")],
  [t("Put stock in"), t("Use Purchases to receive goods from a supplier, or Stock → Add stock. Every batch has its own expiry date.")],
  [t("Sell"), t("On Sell, search or scan, choose how the customer pays and press Complete sale. The earliest expiry leaves first.")],
  [t("Credit and invoices"), t("Set a credit limit on a customer to sell on credit, and take repayments on the Credit page.")],
  [t("Watch expiry"), t("Stock → Expiry lists batches to sell first or write off. Stock counts fix differences with the shelf.")],
  [t("Spending and books"), t("Record expenses, approve them, then read Accounting and Reports.")],
];

export function HowToUse() {
  return (
    <Page>
      <PageHead title={t("How to use KAJIPharm POS")} sub={t("Six steps from an empty shelf to your reports")} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {STEPS.map(([title, text], i) => (
          <Panel key={title}>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-sm font-semibold text-brand-600">{i + 1}</span>
            <h2 className="mt-4 text-base font-medium text-ink">{title}</h2>
            <p className="mt-1.5 text-sm text-muted">{text}</p>
          </Panel>
        ))}
      </div>
    </Page>
  );
}
