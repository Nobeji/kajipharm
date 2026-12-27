import { useState } from 'react';
import { useSession } from '@/App';
import { Badge, Button, FormModal, Page, PageHead, Panel, SearchBox, Table, type FieldSpec } from '@/components/kit';
import { api, useApi, type Medicine } from '@/lib/api';
import { downloadCsv, num, tzs } from '@/lib/format';
import { t } from '@/lib/i18n';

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
    { name: 'name', label: t("Brand name"), required: true, half: true },
    { name: 'generic_name', label: t("Generic name"), half: true },
    { name: 'strength', label: t("Strength"), half: true },
    { name: 'form', label: t("Form"), half: true, suggestions: [t("Tablet"), t("Capsule"), t("Syrup"), t("Injection"), t("Cream"), t("Drops"), t("Sachet"), t("Device")] },
    { name: 'category', label: t("Category"), half: true, suggestions: [...new Set([...categories, 'Pain relief', 'Antibiotics', 'Antimalarials', 'Vitamins', 'Diabetes', 'Cough & cold', 'Digestive'])] },
    { name: 'unit', label: t("Sold per"), half: true, suggestions: [t("piece"), t("tablet"), t("strip"), t("bottle"), t("sachet"), t("box"), t("tube")] },
    { name: 'barcode', label: t("Barcode"), half: true },
    { name: 'reorder_level', label: t("Reorder level"), type: 'number', half: true },
    { name: 'buying_price', label: t("Buying price (TZS)"), type: 'number', half: true },
    { name: 'selling_price', label: t("Selling price (TZS)"), type: 'number', half: true, hint: t("Applies to stock on the shelf") },
    { name: 'requires_prescription', label: t("Prescription only medicine"), type: 'checkbox' },
  ];

  return (
    <Page>
      <PageHead
        title={t("Medicines")}
        sub={t("Your product list and prices")}
        actions={
          <>
            <Button variant="ghost" disabled={!rows?.length} onClick={() => downloadCsv('medicines.csv', rows!.map(({ batches, ...m }) => m))}>{t("Export CSV")}</Button>
            {canEdit && <Button onClick={() => setEditing({ reorder_level: 10, unit: t("piece"), category: t("General") })}>{t("Add medicine")}</Button>}
          </>
        }
      />
      <div className="flex flex-col gap-3 sm:flex-row">
        <SearchBox value={query} onChange={setQuery} placeholder={t("Name, generic or barcode")} />
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label={t("Category")} className="rounded-full border border-line bg-white px-4 py-2.5 text-sm outline-none">
          <option value="">{t("All categories")}</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <Panel>
        <Table head={[t("Medicine"), t("Category"), t("Barcode"), ...(canEdit ? [t("Buying")] : []), t("Selling"), t("In stock"), canEdit ? '' : t("Unit")]} rows={rows} error={error} empty={t("No medicines match.")}>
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
                    <Button small variant="ghost" onClick={() => setEditing({ ...m, selling_price: m.price })}>{t("Edit")}</Button>
                    {user.role === 'admin' && (
                      <Button small variant="danger" onClick={async () => { if (confirm(`${t('Remove ')}${m.name}${t(' from the list? Past sales stay in your reports.')}`)) { await api(`medicines/${m.id}`, undefined, 'DELETE').catch((e) => alert(e.message)); reload(); } }}>{t("Remove")}</Button>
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
        title={editing?.id ? t("Edit medicine") : t("Add medicine")}
        initial={editing}
        onClose={() => setEditing(null)}
        fields={fields}
        note={editing?.id ? undefined : t("Add its stock afterwards on the Stock or Purchases page.")}
        onSubmit={async (v) => {
          await api(v.id ? `medicines/${v.id}` : 'medicines', v, v.id ? 'PUT' : 'POST');
          reload();
        }}
      />
    </Page>
  );
}
