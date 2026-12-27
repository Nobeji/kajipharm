import { useState } from 'react';
import { useSession } from '@/App';
import { Badge, Button, Field, FormModal, Modal, Page, PageHead, Panel, Select, Stat, Stats, Table } from '@/components/kit';
import { LineEditor } from '@/components/LineEditor';
import { esc, letterhead, printHtml } from '@/components/Receipt';
import { api, useApi, type Customer, type Medicine } from '@/lib/api';
import { day, isoDay, METHOD_LABEL, num, PAY_METHODS, tzs } from '@/lib/format';
import { t } from '@/lib/i18n';

export default function Invoices() {
  const { settings } = useSession();
  const { data, error, reload } = useApi<any[]>('invoices');
  const customers = useApi<Customer[]>('customers');
  const medicines = useApi<{ medicines: Medicine[] }>('medicines');
  const [creating, setCreating] = useState(false);
  const [paying, setPaying] = useState<Record<string, any> | null>(null);
  const [form, setForm] = useState({ customer_id: '', due_date: isoDay(14), note: '' });
  const unpaid = data?.filter((i) => i.status === 'unpaid') ?? [];
  const byId = new Map(medicines.data?.medicines.map((m) => [m.id, m]));
  const sum = (list: any[]) => list.reduce((a, i) => a + i.total, 0);

  const print = (i: any) =>
    printHtml(
      `${t('Invoice ')}${i.id}`,
      `${letterhead(settings)}<p class="b">${t('INVOICE INV-')}${i.id}</p><p>${t('Bill to: ')}${esc(i.customer)} ${esc(i.customer_phone)}</p><p>${t('Date: ')}${day(i.created_at)}${t(' · Due: ')}${day(i.due_date)}</p><hr>
<table><tr><th>Item</th><th class="r">Qty</th><th class="r">Price</th><th class="r">Amount</th></tr>${i.items
        .map((x: any) => `<tr><td>${esc(x.name)} ${esc(x.strength)}</td><td class="r">${x.quantity}</td><td class="r">${num(x.unit_price)}</td><td class="r">${num(x.quantity * x.unit_price)}</td></tr>`)
        .join('')}</table><hr><p class="r b">TOTAL ${tzs(i.total)}</p>${i.note ? `<p>${esc(i.note)}</p>` : ''}`,
      false,
    );

  return (
    <Page>
      <PageHead title={t("Invoices")} sub={t("Bill customers now, take the stock out when they pay")} actions={<Button onClick={() => setCreating(true)}>{t("New invoice")}</Button>} />
      <Stats>
        <Stat tone="brand" label={t("Unpaid")} value={tzs(sum(unpaid))} />
        <Stat label={t("Overdue")} value={tzs(sum(unpaid.filter((i) => i.overdue)))} />
        <Stat label={t("Open invoices")} value={num(unpaid.length)} />
        <Stat label={t("Paid")} value={num(data?.filter((i) => i.status === 'paid').length ?? 0)} />
      </Stats>
      <Panel>
        <Table head={[t("Invoice"), t("Customer"), t("Due"), t("Status"), t("Total"), '']} rows={data} error={error} empty={t("No invoices yet.")}>
          {(i) => (
            <tr key={i.id}>
              <td className="font-medium text-ink">INV-{i.id}</td>
              <td className="text-ink">{i.customer}</td>
              <td className="text-muted">{day(i.due_date)}</td>
              <td><Badge tone={i.status === 'paid' ? 'green' : i.status === 'cancelled' ? 'gray' : i.overdue ? 'red' : 'amber'}>{i.overdue ? 'overdue' : i.status}{i.receipt_no ? ` · ${i.receipt_no}` : ''}</Badge></td>
              <td className="text-ink">{tzs(i.total)}</td>
              <td>
                <div className="flex justify-end gap-1.5">
                  <Button small variant="ghost" onClick={() => print(i)}>{t("Print")}</Button>
                  {i.status === 'unpaid' && (
                    <>
                      <Button small onClick={() => setPaying({ id: i.id, method: 'cash' })}>{t("Mark paid")}</Button>
                      <Button small variant="danger" onClick={async () => { if (confirm(`${t('Cancel invoice INV-')}${i.id}?`)) { await api(`invoices/${i.id}/cancel`, {}).catch((e) => alert(e.message)); reload(); } }}>{t("Cancel")}</Button>
                    </>
                  )}
                </div>
              </td>
            </tr>
          )}
        </Table>
      </Panel>

      <Modal open={creating} title={t("New invoice")} onClose={() => setCreating(false)} wide>
        <LineEditor
          options={medicines.data?.medicines.map((m) => ({ value: m.id, label: `${m.name} ${m.strength ?? ''} (${m.sellable}${t(' in stock')})` })) ?? []}
          columns={[{ name: 'quantity', label: t("Quantity"), type: 'number' }, { name: 'unit_price', label: t("Unit price"), type: 'number' }]}
          onPick={(id) => ({ unit_price: String(byId.get(id)?.price ?? ''), quantity: '1' })}
          header={
            <div className="grid gap-3 sm:grid-cols-3">
              <Select label={t("Customer")} required value={form.customer_id} onChange={(e) => setForm({ ...form, customer_id: e.target.value })}>
                <option value="">{t("Choose...")}</option>
                {customers.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
              <Field label={t("Due date")} type="date" required value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
              <Field label={t("Note")} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
              {customers.data?.length === 0 && <p className="text-xs text-amber-700 sm:col-span-3">{t("Add a customer first, on the Customers page.")}</p>}
            </div>
          }
          total={(lines) => tzs(lines.reduce((a, l) => a + Number(l.quantity || 0) * Number(l.unit_price || 0), 0))}
          submitLabel={t("Create invoice")}
          onClose={() => setCreating(false)}
          onSubmit={async (items) => {
            await api('invoices', { ...form, items });
            setForm({ customer_id: '', due_date: isoDay(14), note: '' });
            reload();
          }}
        />
      </Modal>

      <FormModal
        title={t("Record payment")}
        initial={paying}
        onClose={() => setPaying(null)}
        submitLabel={t("Mark paid")}
        note={t("This records a sale and takes the items out of stock. Choose Credit to hand over the goods and collect later.")}
        fields={[
          { name: 'method', label: t("Payment method"), required: true, options: [...PAY_METHODS, 'credit'].map((m) => ({ value: m, label: METHOD_LABEL[m] })) },
          { name: 'reference', label: t("Reference") },
        ]}
        onSubmit={async (v) => {
          await api(`invoices/${v.id}/pay`, v);
          reload();
          medicines.reload();
        }}
      />
    </Page>
  );
}
