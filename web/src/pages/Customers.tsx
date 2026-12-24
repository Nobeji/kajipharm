import { useState } from 'react';
import { useSession } from '@/App';
import { Badge, Button, FormModal, Page, PageHead, Panel, SearchBox, Stat, Stats, Table, type FieldSpec } from '@/components/kit';
import { api, useApi, type Customer } from '@/lib/api';
import { dateTime, day, METHOD_LABEL, num, PAY_METHODS, tzs } from '@/lib/format';

export function Customers() {
  const { user } = useSession();
  const { data, error, reload } = useApi<Customer[]>('customers');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Record<string, any> | null>(null);
  const rows = data?.filter((c) => `${c.name} ${c.phone ?? ''}`.toLowerCase().includes(query.toLowerCase()));
  const fields: FieldSpec[] = [
    { name: 'name', label: 'Name', required: true },
    { name: 'phone', label: 'Phone', type: 'tel' },
    { name: 'address', label: 'Address' },
    ...(user.role === 'admin' ? [{ name: 'credit_limit', label: 'Credit limit (TZS)', type: 'number', hint: '0 means no credit' } as FieldSpec] : []),
  ];

  return (
    <Page>
      <PageHead title="Customers" sub="Who buys from you" actions={<Button onClick={() => setEditing({ credit_limit: 0 })}>Add customer</Button>} />
      <Panel>
        <div className="mb-4"><SearchBox value={query} onChange={setQuery} placeholder="Name or phone" /></div>
        <Table head={['Name', 'Phone', 'Last visit', 'Total bought', 'Owes', '']} rows={rows} error={error} empty="No customers yet.">
          {(c) => (
            <tr key={c.id}>
              <td className="font-medium text-ink">{c.name}<p className="text-xs font-normal text-muted">{c.address}</p></td>
              <td className="text-muted">{c.phone ?? '—'}</td>
              <td className="text-muted">{c.last_visit ? day(c.last_visit) : '—'}</td>
              <td className="text-ink">{tzs(c.spent)}</td>
              <td>{c.balance > 0 ? <Badge tone="amber">{tzs(c.balance)}</Badge> : <span className="text-muted">—</span>}</td>
              <td><Button small variant="ghost" onClick={() => setEditing({ ...c })}>Edit</Button></td>
            </tr>
          )}
        </Table>
      </Panel>
      <FormModal
        title={editing?.id ? 'Edit customer' : 'Add customer'}
        initial={editing}
        onClose={() => setEditing(null)}
        fields={fields}
        onSubmit={async (v) => {
          await api(v.id ? `customers/${v.id}` : 'customers', v, v.id ? 'PUT' : 'POST');
          reload();
        }}
      />
    </Page>
  );
}

export function Credit() {
  const customers = useApi<Customer[]>('customers');
  const payments = useApi<any[]>('customers/payments');
  const [paying, setPaying] = useState<Record<string, any> | null>(null);
  const debtors = customers.data?.filter((c) => c.balance > 0).sort((a, b) => b.balance - a.balance);
  const owed = debtors?.reduce((a, c) => a + c.balance, 0) ?? 0;

  return (
    <Page>
      <PageHead title="Credit" sub="Money customers owe and what they have paid back" />
      <Stats>
        <Stat tone="brand" label="Total owed to you" value={tzs(owed)} />
        <Stat label="Customers owing" value={num(debtors?.length ?? 0)} />
      </Stats>
      <Panel title="Balances">
        <Table head={['Customer', 'Phone', 'Credit limit', 'Owes', '']} rows={debtors} error={customers.error} empty="Nobody owes you money.">
          {(c) => (
            <tr key={c.id}>
              <td className="font-medium text-ink">{c.name}</td>
              <td className="text-muted">{c.phone ?? '—'}</td>
              <td className="text-muted">{tzs(c.credit_limit)}</td>
              <td className="font-medium text-ink">{tzs(c.balance)}</td>
              <td><Button small onClick={() => setPaying({ id: c.id, name: c.name, amount: c.balance, method: 'cash' })}>Receive payment</Button></td>
            </tr>
          )}
        </Table>
      </Panel>
      <Panel title="Payments received">
        <Table head={['Date', 'Customer', 'Method', 'Received by', 'Amount']} rows={payments.data} error={payments.error} empty="No payments yet.">
          {(p) => (
            <tr key={p.id}>
              <td className="text-muted">{dateTime(p.created_at)}</td>
              <td className="text-ink">{p.customer}</td>
              <td className="text-muted">{METHOD_LABEL[p.method]} {p.reference}</td>
              <td className="text-muted">{p.by_name}</td>
              <td className="font-medium text-emerald-700">{tzs(p.amount)}</td>
            </tr>
          )}
        </Table>
      </Panel>
      <FormModal
        title={`Payment from ${paying?.name ?? ''}`}
        initial={paying}
        onClose={() => setPaying(null)}
        fields={[
          { name: 'amount', label: 'Amount (TZS)', type: 'number', required: true },
          { name: 'method', label: 'Method', required: true, options: PAY_METHODS.map((m) => ({ value: m, label: METHOD_LABEL[m] })) },
          { name: 'reference', label: 'Reference' },
        ]}
        onSubmit={async (v) => {
          await api(`customers/${v.id}/payments`, v);
          customers.reload();
          payments.reload();
        }}
      />
    </Page>
  );
}
