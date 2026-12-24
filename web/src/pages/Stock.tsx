import { useState } from 'react';
import { useSession } from '@/App';
import { Alert, Badge, Button, Field, FormModal, Page, PageHead, Panel, SearchBox, Stat, Stats, Table, Tabs } from '@/components/kit';
import { api, useApi, type Batch, type Medicine } from '@/lib/api';
import { dateTime, day, isoDay, num, tzs } from '@/lib/format';

type Row = Batch & { medicine: Medicine };
const MOVEMENT: Record<string, string> = { sale: 'Sale', restock: 'Stock added', adjustment: 'Adjustment', void_return: 'Voided sale', purchase: 'Purchase', count: 'Stock count', write_off: 'Write off' };

export default function Stock() {
  const { user, settings } = useSession();
  const canEdit = user.role !== 'cashier';
  const [tab, setTab] = useState<'levels' | 'expiry' | 'movements' | 'counts'>('levels');
  const [query, setQuery] = useState('');
  const medicines = useApi<{ medicines: Medicine[] }>('medicines');
  const movements = useApi<any[]>(tab === 'movements' ? 'stock/movements' : null);
  const counts = useApi<any[]>(tab === 'counts' ? 'stock/counts' : null);
  const [adding, setAdding] = useState<Record<string, any> | null>(null);
  const [adjusting, setAdjusting] = useState<Record<string, any> | null>(null);

  const list = medicines.data?.medicines;
  const needle = query.toLowerCase();
  const batches: Row[] | undefined = list?.flatMap((m) => m.batches.filter((b) => b.quantity > 0).map((b) => ({ ...b, medicine: m })));
  const shown = batches?.filter((b) => !needle || `${b.medicine.name} ${b.batch_number}`.toLowerCase().includes(needle));
  const limit = isoDay(settings.expiry_days);
  const expiring = shown?.filter((b) => b.expiry_date <= limit).sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
  const value = batches?.reduce((a, b) => a + b.quantity * (b.expired ? 0 : (b.buying_price ?? b.selling_price)), 0) ?? 0;
  const low = list?.filter((m) => m.sellable > 0 && m.sellable <= m.reorder_level).length ?? 0;
  const out = list?.filter((m) => m.sellable <= 0).length ?? 0;

  const label = (b: Row) => `${b.medicine.name} ${b.medicine.strength ?? ''} · ${b.batch_number}`;
  const writeOff = (b: Row) => setAdjusting({ id: b.id, title: label(b), direction: 'remove', quantity: b.quantity, reason: 'Expired', write_off: true });

  const batchTable = (rows: Row[] | undefined, empty: string) => (
    <Table head={['Medicine', 'Batch', 'Expiry', 'Quantity', ...(canEdit ? ['Buying'] : []), 'Selling', '']} rows={rows} error={medicines.error} empty={empty}>
      {(b) => (
        <tr key={b.id}>
          <td className="font-medium text-ink">{b.medicine.name} {b.medicine.strength}</td>
          <td className="text-muted">{b.batch_number}</td>
          <td><Badge tone={b.expired ? 'red' : b.expiry_date <= limit ? 'amber' : 'green'}>{b.expired ? 'Expired ' : ''}{day(b.expiry_date)}</Badge></td>
          <td className="text-ink">{num(b.quantity)} <span className="text-muted">{b.medicine.unit}</span></td>
          {canEdit && <td className="text-muted">{tzs(b.buying_price ?? 0)}</td>}
          <td className="text-muted">{tzs(b.selling_price)}</td>
          <td>
            {canEdit && (
              <div className="flex justify-end gap-1.5">
                <Button small variant="ghost" onClick={() => setAdjusting({ id: b.id, title: label(b), direction: 'add' })}>Adjust</Button>
                {b.expired && <Button small variant="danger" onClick={() => writeOff(b)}>Write off</Button>}
              </div>
            )}
          </td>
        </tr>
      )}
    </Table>
  );

  return (
    <Page>
      <PageHead title="Stock" sub="Batches, expiry dates and every movement. The till sells the earliest expiry first." actions={canEdit && <Button onClick={() => setAdding({ buying_price: '', selling_price: '' })}>Add stock</Button>} />
      <Stats>
        <Stat tone="brand" label={canEdit ? 'Stock value (cost)' : 'Stock value (retail)'} value={tzs(value)} />
        <Stat label="Low stock" value={num(low)} />
        <Stat label="Out of stock" value={num(out)} />
        <Stat label={`Expired or within ${settings.expiry_days} days`} value={num(batches?.filter((b) => b.expiry_date <= limit).length ?? 0)} />
      </Stats>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={tab} onChange={setTab} options={[{ value: 'levels', label: 'Batches' }, { value: 'expiry', label: 'Expiry' }, { value: 'movements', label: 'Movements' }, { value: 'counts', label: 'Stock counts' }]} />
        {(tab === 'levels' || tab === 'expiry' || tab === 'counts') && <SearchBox value={query} onChange={setQuery} placeholder="Medicine or batch" />}
      </div>

      {tab === 'levels' && <Panel>{batchTable(shown, 'No stock yet.')}</Panel>}
      {tab === 'expiry' && <Panel>{batchTable(expiring, 'Nothing is close to expiry.')}</Panel>}
      {tab === 'movements' && (
        <Panel>
          <Table head={['Date', 'Medicine', 'Type', 'Note', 'By', 'Quantity']} rows={movements.data} error={movements.error}>
            {(m) => (
              <tr key={m.id}>
                <td className="text-muted">{dateTime(m.created_at)}</td>
                <td className="text-ink">{m.medicine} <span className="text-muted">· {m.batch_number}</span></td>
                <td className="text-muted">{MOVEMENT[m.type]}</td>
                <td className="text-muted">{m.reason}</td>
                <td className="text-muted">{m.by_name}</td>
                <td className={`font-medium ${m.quantity_delta > 0 ? 'text-emerald-700' : 'text-red-600'}`}>{m.quantity_delta > 0 ? '+' : ''}{num(m.quantity_delta)}</td>
              </tr>
            )}
          </Table>
        </Panel>
      )}
      {tab === 'counts' && (
        <>
          {canEdit && <CountSheet rows={shown ?? []} onSaved={() => { medicines.reload(); counts.reload(); }} />}
          <Panel title="Past counts">
            <Table head={['Date', 'Note', 'By', 'Batches', 'Difference', 'Value']} rows={counts.data} error={counts.error} empty="No counts yet.">
              {(c) => (
                <tr key={c.id}>
                  <td className="text-muted">{dateTime(c.created_at)}</td>
                  <td className="text-ink">{c.note ?? '—'}</td>
                  <td className="text-muted">{c.by_name}</td>
                  <td className="text-muted">{num(c.lines)}</td>
                  <td className="text-ink">{num(c.difference)}</td>
                  <td className={c.value < 0 ? 'text-red-600' : 'text-ink'}>{tzs(c.value)}</td>
                </tr>
              )}
            </Table>
          </Panel>
        </>
      )}

      <FormModal
        wide
        title="Add stock"
        initial={adding}
        onClose={() => setAdding(null)}
        note="For goods bought from a supplier, record them under Purchases so the amount you owe is tracked too."
        fields={[
          { name: 'medicine_id', label: 'Medicine', required: true, options: list?.map((m) => ({ value: m.id, label: `${m.name} ${m.strength ?? ''}` })) ?? [] },
          { name: 'batch_number', label: 'Batch number', required: true, half: true },
          { name: 'expiry_date', label: 'Expiry date', type: 'date', required: true, half: true },
          { name: 'quantity', label: 'Quantity', type: 'number', required: true, half: true },
          { name: 'buying_price', label: 'Buying price (TZS)', type: 'number', required: true, half: true },
          { name: 'selling_price', label: 'Selling price (TZS)', type: 'number', required: true, half: true },
        ]}
        onSubmit={async (v) => {
          await api('batches', v);
          medicines.reload();
        }}
      />
      <FormModal
        title={adjusting?.title ?? ''}
        initial={adjusting}
        onClose={() => setAdjusting(null)}
        fields={[
          { name: 'direction', label: 'Change', required: true, options: [{ value: 'add', label: 'Add to stock' }, { value: 'remove', label: 'Remove from stock' }] },
          { name: 'quantity', label: 'Quantity', type: 'number', required: true },
          { name: 'reason', label: 'Reason', required: true, suggestions: ['Damaged', 'Expired', 'Returned by customer', 'Counting error'] },
        ]}
        onSubmit={async (v) => {
          await api(`batches/${v.id}/adjust`, { delta: Number(v.quantity) * (v.direction === 'add' ? 1 : -1), reason: v.reason, write_off: Boolean(v.write_off) });
          medicines.reload();
        }}
      />
    </Page>
  );
}

function CountSheet({ rows, onSaved }: { rows: Row[]; onSaved: () => void }) {
  const [counted, setCounted] = useState<Record<number, { expected: number; counted: string }>>({});
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const lines = Object.entries(counted).filter(([, v]) => v.counted !== '');

  const save = async () => {
    setBusy(true);
    try {
      await api('stock/counts', { note, lines: lines.map(([batch_id, v]) => ({ batch_id, expected: v.expected, counted: v.counted })) });
      setCounted({});
      setNote('');
      setMessage({ tone: 'success', text: 'Count saved and stock updated.' });
      onSaved();
    } catch (e: any) {
      setMessage({ tone: 'error', text: e.message });
    }
    setBusy(false);
  };

  return (
    <Panel title="New count" action={<Button small disabled={!lines.length || busy} onClick={save}>Save count ({lines.length})</Button>}>
      <p className="mb-4 text-sm text-muted">Type what you find on the shelf. Batches you leave empty are not changed.</p>
      {message && <div className="mb-4"><Alert tone={message.tone}>{message.text}</Alert></div>}
      <div className="mb-4 max-w-sm"><Field label="Note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Month end count" /></div>
      <div className="max-h-[420px] overflow-y-auto">
        <Table head={['Medicine', 'Batch', 'System', 'Counted']} rows={rows} empty="No stock to count.">
          {(b) => (
            <tr key={b.id}>
              <td className="text-ink">{b.medicine.name} {b.medicine.strength}</td>
              <td className="text-muted">{b.batch_number}</td>
              <td className="text-muted">{num(b.quantity)}</td>
              <td>
                <input
                  inputMode="numeric"
                  aria-label={`Counted ${b.medicine.name} ${b.batch_number}`}
                  value={counted[b.id]?.counted ?? ''}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, '');
                    setMessage(null);
                    setCounted((c) => ({ ...c, [b.id]: { expected: c[b.id]?.expected ?? b.quantity, counted: v } }));
                  }}
                  className="w-24 rounded-xl border border-line bg-white px-3 py-1.5 text-right text-sm outline-none focus:border-brand-500"
                />
              </td>
            </tr>
          )}
        </Table>
      </div>
    </Panel>
  );
}
