import { useState } from 'react';
import { useSession } from '@/App';
import { Badge, Button, FormModal, Page, PageHead, Panel, SearchBox, Table, type FieldSpec } from '@/components/kit';
import { api, useApi, type Medicine } from '@/lib/api';
import { downloadCsv, num, tzs } from '@/lib/format';

export default function Medicines() {
  const { user } = useSession();
  const canEdit = user.role !== 'cashier';
  const { data, error, reload } = useApi<{ medicines: Medicine[] }>('medicines');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [editing, setEditing] = useState<Record<string, any> | null>(null);

  const list = data?.medicines;
  const categories = [...new Set(list?.map((m) => m.category))].sort();
  const needle = query.toLowerCase();
  const rows = list?.filter((m) => (!category || m.category === category) && (!needle || `${m.name} ${m.generic_name ?? ''} ${m.barcode ?? ''}`.toLowerCase().includes(needle)));

  const fields: FieldSpec[] = [
    { name: 'name', label: 'Brand name', required: true, half: true },
    { name: 'generic_name', label: 'Generic name', half: true },
    { name: 'strength', label: 'Strength', half: true },
    { name: 'form', label: 'Form', half: true, suggestions: ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Cream', 'Drops', 'Sachet', 'Device'] },
    { name: 'category', label: 'Category', half: true, suggestions: [...new Set([...categories, 'Pain relief', 'Antibiotics', 'Antimalarials', 'Vitamins', 'Diabetes', 'Cough & cold', 'Digestive'])] },
    { name: 'unit', label: 'Sold per', half: true, suggestions: ['piece', 'tablet', 'strip', 'bottle', 'sachet', 'box', 'tube'] },
    { name: 'barcode', label: 'Barcode', half: true },
    { name: 'reorder_level', label: 'Reorder level', type: 'number', half: true },
    { name: 'buying_price', label: 'Buying price (TZS)', type: 'number', half: true },
    { name: 'selling_price', label: 'Selling price (TZS)', type: 'number', half: true, hint: 'Applies to stock on the shelf' },
    { name: 'requires_prescription', label: 'Prescription only medicine', type: 'checkbox' },
  ];

  return (
    <Page>
      <PageHead
        title="Medicines"
        sub="Your product list and prices"
        actions={
          <>
            <Button variant="ghost" disabled={!rows?.length} onClick={() => downloadCsv('medicines.csv', rows!.map(({ batches, ...m }) => m))}>Export CSV</Button>
            {canEdit && <Button onClick={() => setEditing({ reorder_level: 10, unit: 'piece', category: 'General' })}>Add medicine</Button>}
          </>
        }
      />
      <div className="flex flex-col gap-3 sm:flex-row">
        <SearchBox value={query} onChange={setQuery} placeholder="Name, generic or barcode" />
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category" className="rounded-full border border-line bg-white px-4 py-2.5 text-sm outline-none">
          <option value="">All categories</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <Panel>
        <Table head={['Medicine', 'Category', 'Barcode', ...(canEdit ? ['Buying'] : []), 'Selling', 'In stock', canEdit ? '' : 'Unit']} rows={rows} error={error} empty="No medicines match.">
          {(m) => (
            <tr key={m.id}>
              <td className="font-medium text-ink">
                {m.name} {m.strength} {m.requires_prescription && <Badge tone="blue">Rx</Badge>}
                <p className="text-xs font-normal text-muted">{[m.generic_name, m.form].filter(Boolean).join(' · ')}</p>
              </td>
              <td className="text-muted">{m.category}</td>
              <td className="text-muted">{m.barcode ?? '—'}</td>
              {canEdit && <td className="text-muted">{tzs(m.buying_price ?? 0)}</td>}
              <td className="text-ink">{tzs(m.price)}</td>
              <td><Badge tone={m.sellable <= 0 ? 'red' : m.sellable <= m.reorder_level ? 'amber' : 'green'}>{num(m.sellable)}</Badge></td>
              <td>
                {canEdit ? (
                  <div className="flex justify-end gap-1.5">
                    <Button small variant="ghost" onClick={() => setEditing({ ...m, selling_price: m.price })}>Edit</Button>
                    {user.role === 'admin' && (
                      <Button small variant="danger" onClick={async () => { if (confirm(`Remove ${m.name} from the list? Past sales stay in your reports.`)) { await api(`medicines/${m.id}`, undefined, 'DELETE').catch((e) => alert(e.message)); reload(); } }}>Remove</Button>
                    )}
                  </div>
                ) : m.unit}
              </td>
            </tr>
          )}
        </Table>
      </Panel>
      <FormModal
        wide
        title={editing?.id ? 'Edit medicine' : 'Add medicine'}
        initial={editing}
        onClose={() => setEditing(null)}
        fields={fields}
        note={editing?.id ? undefined : 'Add its stock afterwards on the Stock or Purchases page.'}
        onSubmit={async (v) => {
          await api(v.id ? `medicines/${v.id}` : 'medicines', v, v.id ? 'PUT' : 'POST');
          reload();
        }}
      />
    </Page>
  );
}
