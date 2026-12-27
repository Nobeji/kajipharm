import { useState } from 'react';
import { Badge, Button, Field, FormModal, Modal, Page, PageHead, Panel, Select, Stat, Stats, Table, Tabs } from '@/components/kit';
import { LineEditor } from '@/components/LineEditor';
import { api, useApi, type Medicine } from '@/lib/api';
import { day, num, tzs } from '@/lib/format';
import { t } from '@/lib/i18n';

export default function Purchases() {
  const [tab, setTab] = useState<'purchases' | 'suppliers'>('purchases');
  const purchases = useApi<any[]>('purchases');
  const suppliers = useApi<any[]>('suppliers');
  const medicines = useApi<{ medicines: Medicine[] }>('medicines');
  const [receiving, setReceiving] = useState(false);
  const [paying, setPaying] = useState<Record<string, any> | null>(null);
  const [supplier, setSupplier] = useState<Record<string, any> | null>(null);
  const [form, setForm] = useState({ supplier_id: '', invoice_ref: '', paid: '' });
  const byId = new Map(medicines.data?.medicines.map((m) => [m.id, m]));
  const owed = suppliers.data?.reduce((a, s) => a + s.owed, 0) ?? 0;
  const lineTotal = (l: Record<string, string>) => Number(l.quantity || 0) * Number(l.buying_price || 0);

  return (
    <Page>
      <PageHead
        title={t("Purchases")}
        sub={t("Goods received and what you owe suppliers")}
        actions={
          <>
            <Button variant="ghost" onClick={() => setSupplier({})}>{t("Add supplier")}</Button>
            <Button onClick={() => setReceiving(true)}>{t("Receive goods")}</Button>
          </>
        }
      />
      <Stats>
        <Stat tone="brand" label={t("Owed to suppliers")} value={tzs(owed)} />
        <Stat label={t("Purchases recorded")} value={num(purchases.data?.length ?? 0)} />
        <Stat label={t("Suppliers")} value={num(suppliers.data?.length ?? 0)} />
      </Stats>
      <Tabs value={tab} onChange={setTab} options={[{ value: 'purchases', label: t("Purchases") }, { value: 'suppliers', label: t("Suppliers") }]} />

      {tab === 'purchases' ? (
        <Panel>
          <Table head={[t("Date"), t("Supplier"), t("Items"), t("Total"), t("Balance"), '']} rows={purchases.data} error={purchases.error} empty={t("No purchases yet.")}>
            {(p) => (
              <tr key={p.id}>
                <td className="text-muted">{day(p.created_at)}<p className="text-xs">{p.invoice_ref}</p></td>
                <td className="font-medium text-ink">{p.supplier}</td>
                <td className="text-xs text-muted">{p.items?.map((i: any) => `${i.name} ×${i.quantity}`).join(', ')}</td>
                <td className="text-ink">{tzs(p.total)}</td>
                <td>{p.total > p.paid ? <Badge tone="amber">{tzs(p.total - p.paid)}</Badge> : <Badge tone="green">{t("Paid")}</Badge>}</td>
                <td>{p.total > p.paid && <Button small variant="ghost" onClick={() => setPaying({ id: p.id, amount: p.total - p.paid })}>{t("Pay")}</Button>}</td>
              </tr>
            )}
          </Table>
        </Panel>
      ) : (
        <Panel>
          <Table head={[t("Supplier"), t("Phone"), t("Address"), t("Bought"), t("Owed"), '']} rows={suppliers.data} error={suppliers.error} empty={t("No suppliers yet.")}>
            {(s) => (
              <tr key={s.id}>
                <td className="font-medium text-ink">{s.name}</td>
                <td className="text-muted">{s.phone ?? '—'}</td>
                <td className="text-muted">{s.address ?? '—'}</td>
                <td className="text-ink">{tzs(s.bought)}</td>
                <td className="text-ink">{tzs(s.owed)}</td>
                <td><Button small variant="ghost" onClick={() => setSupplier({ ...s })}>{t("Edit")}</Button></td>
              </tr>
            )}
          </Table>
        </Panel>
      )}

      <Modal open={receiving} title={t("Receive goods")} onClose={() => setReceiving(false)} wide>
        <LineEditor
          options={medicines.data?.medicines.map((m) => ({ value: m.id, label: `${m.name} ${m.strength ?? ''}` })) ?? []}
          columns={[
            { name: 'batch_number', label: t("Batch no.") },
            { name: 'expiry_date', label: t("Expiry"), type: 'date' },
            { name: 'quantity', label: t("Quantity"), type: 'number' },
            { name: 'buying_price', label: t("Buy price"), type: 'number' },
            { name: 'selling_price', label: t("Sell price"), type: 'number' },
          ]}
          onPick={(id) => ({ buying_price: String(byId.get(id)?.buying_price ?? ''), selling_price: String(byId.get(id)?.price ?? '') })}
          header={
            <div className="grid gap-3 sm:grid-cols-3">
              <Select label={t("Supplier")} required value={form.supplier_id} onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}>
                <option value="">{t("Choose...")}</option>
                {suppliers.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
              <Field label={t("Supplier invoice no.")} value={form.invoice_ref} onChange={(e) => setForm({ ...form, invoice_ref: e.target.value })} />
              <Field label={t("Paid now (TZS)")} type="number" min={0} value={form.paid} onChange={(e) => setForm({ ...form, paid: e.target.value })} />
              {suppliers.data?.length === 0 && <p className="text-xs text-amber-700 sm:col-span-3">{t("Add a supplier first.")}</p>}
            </div>
          }
          total={(lines) => tzs(lines.reduce((a, l) => a + lineTotal(l), 0))}
          submitLabel={t("Receive into stock")}
          onClose={() => setReceiving(false)}
          onSubmit={async (items) => {
            await api('purchases', { ...form, paid: form.paid || 0, items });
            setForm({ supplier_id: '', invoice_ref: '', paid: '' });
            purchases.reload();
            suppliers.reload();
            medicines.reload();
          }}
        />
      </Modal>

      <FormModal
        title={t("Pay supplier")}
        initial={paying}
        onClose={() => setPaying(null)}
        fields={[{ name: 'amount', label: t("Amount (TZS)"), type: 'number', required: true }]}
        onSubmit={async (v) => {
          await api(`purchases/${v.id}/pay`, v);
          purchases.reload();
          suppliers.reload();
        }}
      />
      <FormModal
        title={supplier?.id ? t("Edit supplier") : t("Add supplier")}
        initial={supplier}
        onClose={() => setSupplier(null)}
        fields={[{ name: 'name', label: t("Name"), required: true }, { name: 'phone', label: t("Phone"), type: 'tel' }, { name: 'address', label: t("Address") }]}
        onSubmit={async (v) => {
          await api(v.id ? `suppliers/${v.id}` : 'suppliers', v, v.id ? 'PUT' : 'POST');
          suppliers.reload();
        }}
      />
    </Page>
  );
}
