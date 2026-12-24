import { useState } from 'react';
import { useSession } from '@/App';
import { Badge, Button, Field, FormModal, Modal, Page, PageHead, Panel, SearchBox, Stat, Stats, Table } from '@/components/kit';
import { ReceiptView } from '@/components/Receipt';
import { api, useApi } from '@/lib/api';
import { dateTime, downloadCsv, isoDay, METHOD_LABEL, num, tzs } from '@/lib/format';

export default function Sales() {
  const { user } = useSession();
  const [from, setFrom] = useState(isoDay(-29));
  const [to, setTo] = useState(isoDay());
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<any>(null);
  const [voiding, setVoiding] = useState<Record<string, any> | null>(null);
  const { data, error, reload } = useApi<{ sales: any[] }>(from && to ? `sales?from=${from}&to=${to}` : null);

  const needle = query.toLowerCase();
  const rows = data?.sales.filter((s) => !needle || `${s.receipt_no} ${s.customer_name ?? ''} ${s.cashier_name}`.toLowerCase().includes(needle));
  const good = rows?.filter((s) => s.status === 'completed') ?? [];
  const total = good.reduce((a, s) => a + s.total, 0);

  return (
    <Page>
      <PageHead
        title="Sales history"
        sub="Receipts, reprints and voids"
        actions={<Button variant="ghost" onClick={() => downloadCsv(`sales-${from}-${to}.csv`, rows ?? [])} disabled={!rows?.length}>Export CSV</Button>}
      />
      <Stats>
        <Stat tone="brand" label="Sales in this period" value={tzs(total)} />
        <Stat label="Receipts" value={num(good.length)} />
        <Stat label="Average receipt" value={tzs(good.length ? total / good.length : 0)} />
        <Stat label="Voided" value={num((rows?.length ?? 0) - good.length)} />
      </Stats>
      <Panel>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="grid grid-cols-2 gap-2">
            <Field label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            <Field label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <SearchBox value={query} onChange={setQuery} placeholder="Receipt, customer or cashier" />
        </div>
        <Table head={['Receipt', 'Date', 'Customer', 'Cashier', 'Paid by', 'Total', '']} rows={rows} error={error} empty="No sales in this period.">
          {(s) => (
            <tr key={s.id}>
              <td className="font-medium text-ink">{s.receipt_no} {s.status === 'voided' && <Badge tone="red">Voided</Badge>}</td>
              <td className="text-muted">{dateTime(s.created_at)}</td>
              <td className="text-muted">{s.customer_name ?? 'Walk-in'}</td>
              <td className="text-muted">{s.cashier_name}</td>
              <td><Badge tone={s.payment_method === 'credit' ? 'amber' : 'blue'}>{METHOD_LABEL[s.payment_method]}</Badge></td>
              <td className={s.status === 'voided' ? 'text-muted line-through' : 'text-ink'}>{tzs(s.total)}</td>
              <td><Button small variant="ghost" onClick={async () => setOpen(await api(`sales/${s.id}`))}>View</Button></td>
            </tr>
          )}
        </Table>
      </Panel>

      <Modal open={open !== null} title={open?.receipt_no ?? ''} onClose={() => setOpen(null)}>
        {open && (
          <ReceiptView sale={open}>
            {user.role === 'admin' && open.status === 'completed' && <Button variant="danger" onClick={() => { setVoiding({ id: open.id }); setOpen(null); }}>Void sale</Button>}
          </ReceiptView>
        )}
      </Modal>
      <FormModal
        title="Void this sale"
        initial={voiding}
        onClose={() => setVoiding(null)}
        submitLabel="Void sale"
        note="The stock goes back to its batches and the sale stops counting. This cannot be undone."
        fields={[{ name: 'reason', label: 'Reason', required: true }]}
        onSubmit={async (v) => {
          await api(`sales/${v.id}/void`, v);
          reload();
        }}
      />
    </Page>
  );
}
