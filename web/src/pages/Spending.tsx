// Expenses, approvals, budgets, advances, recurring bills and payees.
import { useState } from 'react';
import { useSession } from '@/App';
import { Alert, Badge, Button, Field, FormModal, Page, PageHead, Panel, Stat, Stats, Table, type FieldSpec } from '@/components/kit';
import { api, useApi } from '@/lib/api';
import { day, EXPENSE_CATEGORIES, isoDay, METHOD_LABEL, num, PAY_METHODS, thisMonth, tzs } from '@/lib/format';

const methodOptions = PAY_METHODS.map((m) => ({ value: m, label: METHOD_LABEL[m] }));
const STATUS_TONE = { pending: 'amber', approved: 'green', rejected: 'red' } as const;
const sum = (list: any[] | undefined, key = 'amount') => list?.reduce((a, x) => a + x[key], 0) ?? 0;

export function Expenses() {
  const { user, refreshPending } = useSession();
  const expenses = useApi<any[]>('expenses');
  const payees = useApi<any[]>('payees');
  const advances = useApi<any[]>('advances');
  const [adding, setAdding] = useState<Record<string, any> | null>(null);
  const month = expenses.data?.filter((e) => e.spent_on.startsWith(thisMonth()));
  const openAdvances = advances.data?.filter((a) => a.status === 'open') ?? [];

  return (
    <Page>
      <PageHead title="Expenses" sub={user.role === 'admin' ? 'Everything the pharmacy spends' : 'What you have spent. An admin approves it.'} actions={<Button onClick={() => setAdding({ spent_on: isoDay(), method: 'cash' })}>Add expense</Button>} />
      <Stats>
        <Stat tone="brand" label="Approved this month" value={tzs(sum(month?.filter((e) => e.status === 'approved')))} />
        <Stat label="Waiting for approval" value={tzs(sum(expenses.data?.filter((e) => e.status === 'pending')))} />
        <Stat label="Entries this month" value={num(month?.length ?? 0)} />
      </Stats>
      <Panel>
        <Table head={['Date', 'Category', 'Payee', 'Note', 'By', 'Status', 'Amount']} rows={expenses.data} error={expenses.error} empty="No expenses yet.">
          {(e) => (
            <tr key={e.id}>
              <td className="text-muted">{day(e.spent_on)}</td>
              <td className="font-medium text-ink">{e.category}</td>
              <td className="text-muted">{e.payee ?? '—'}</td>
              <td className="text-muted">{e.note}</td>
              <td className="text-muted">{e.by_name}</td>
              <td><Badge tone={STATUS_TONE[e.status as 'pending']}>{e.status}</Badge></td>
              <td className="text-ink">{tzs(e.amount)}</td>
            </tr>
          )}
        </Table>
      </Panel>
      <FormModal
        title="Add expense"
        initial={adding}
        onClose={() => setAdding(null)}
        fields={[
          { name: 'spent_on', label: 'Date', type: 'date', required: true, half: true },
          { name: 'amount', label: 'Amount (TZS)', type: 'number', required: true, half: true },
          { name: 'category', label: 'Category', required: true, suggestions: EXPENSE_CATEGORIES },
          { name: 'payee_id', label: 'Payee', options: payees.data?.map((p) => ({ value: p.id, label: p.name })) ?? [], half: true },
          { name: 'method', label: 'Paid by', required: true, options: methodOptions, half: true },
          ...(openAdvances.length ? [{ name: 'advance_id', label: 'Paid from an advance', options: openAdvances.map((a) => ({ value: a.id, label: `${a.staff}: ${a.purpose} (${tzs(a.amount)})` })) } as FieldSpec] : []),
          { name: 'note', label: 'Note' },
        ]}
        onSubmit={async (v) => {
          await api('expenses', v);
          expenses.reload();
          advances.reload();
          refreshPending();
        }}
      />
    </Page>
  );
}

export function Approvals() {
  const { refreshPending } = useSession();
  const { data, error, reload } = useApi<any[]>('expenses');
  const [problem, setProblem] = useState('');
  const pending = data?.filter((e) => e.status === 'pending');
  const decide = async (id: number, status: string) => {
    setProblem('');
    await api(`expenses/${id}/decide`, { status }).catch((e) => setProblem(e.message));
    reload();
    refreshPending();
  };

  return (
    <Page>
      <PageHead title="Approvals" sub="Expenses your staff recorded" />
      {problem && <Alert>{problem}</Alert>}
      <Panel title="Waiting for you">
        <Table head={['Date', 'By', 'Category', 'Note', 'Amount', '']} rows={pending} error={error} empty="Nothing to approve.">
          {(e) => (
            <tr key={e.id}>
              <td className="text-muted">{day(e.spent_on)}</td>
              <td className="text-ink">{e.by_name}</td>
              <td className="text-ink">{e.category}{e.payee && <span className="text-muted"> · {e.payee}</span>}</td>
              <td className="text-muted">{e.note}</td>
              <td className="font-medium text-ink">{tzs(e.amount)}</td>
              <td>
                <div className="flex justify-end gap-1.5">
                  <Button small onClick={() => decide(e.id, 'approved')}>Approve</Button>
                  <Button small variant="danger" onClick={() => decide(e.id, 'rejected')}>Reject</Button>
                </div>
              </td>
            </tr>
          )}
        </Table>
      </Panel>
    </Page>
  );
}

export function Budgets() {
  const [month, setMonth] = useState(thisMonth());
  const { data, error, reload } = useApi<any[]>(month ? `budgets?month=${month}` : null);
  const [editing, setEditing] = useState<Record<string, any> | null>(null);

  return (
    <Page>
      <PageHead title="Budgets" sub="Plan spending per category and compare it with approved expenses" actions={<Button onClick={() => setEditing({ month })}>Set budget</Button>} />
      <div className="max-w-xs"><Field label="Month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></div>
      <Stats>
        <Stat tone="brand" label="Budgeted" value={tzs(data?.reduce((a, b) => a + (b.budget ?? 0), 0) ?? 0)} />
        <Stat label="Spent" value={tzs(sum(data, 'spent'))} />
      </Stats>
      <Panel>
        <Table head={['Category', 'Used', 'Spent', 'Budget', '']} rows={data} error={error} empty="No budgets for this month.">
          {(b) => {
            const used = b.budget ? (b.spent / b.budget) * 100 : null;
            return (
              <tr key={b.category}>
                <td className="font-medium text-ink">{b.category}</td>
                <td className="w-1/3">
                  {used === null ? <Badge tone="gray">No budget</Badge> : (
                    <div className="h-2 overflow-hidden rounded-full bg-[#f1f2f6]" title={`${Math.round(used)}%`}>
                      <div className={`h-full rounded-full ${used > 100 ? 'bg-red-600' : 'bg-brand-600'}`} style={{ width: `${Math.min(used, 100)}%` }} />
                    </div>
                  )}
                </td>
                <td className={used && used > 100 ? 'text-red-600' : 'text-ink'}>{tzs(b.spent)}</td>
                <td className="text-muted">{b.budget === null ? '—' : tzs(b.budget)}</td>
                <td><Button small variant="ghost" onClick={() => setEditing({ month, category: b.category, amount: b.budget ?? '' })}>Set</Button></td>
              </tr>
            );
          }}
        </Table>
      </Panel>
      <FormModal
        title="Set budget"
        initial={editing}
        onClose={() => setEditing(null)}
        fields={[
          { name: 'month', label: 'Month', type: 'month', required: true },
          { name: 'category', label: 'Category', required: true, suggestions: EXPENSE_CATEGORIES },
          { name: 'amount', label: 'Budget (TZS)', type: 'number', required: true },
        ]}
        onSubmit={async (v) => {
          await api('budgets', v);
          reload();
        }}
      />
    </Page>
  );
}

export function Advances() {
  const { user } = useSession();
  const isAdmin = user.role === 'admin';
  const { data, error, reload } = useApi<any[]>('advances');
  const staff = useApi<any[]>(isAdmin ? 'advances/staff' : null);
  const [giving, setGiving] = useState<Record<string, any> | null>(null);
  const [settling, setSettling] = useState<Record<string, any> | null>(null);
  const open = data?.filter((a) => a.status === 'open');

  return (
    <Page>
      <PageHead title="Advances" sub="Cash given to staff to spend, cleared with expenses and returns" actions={isAdmin && <Button onClick={() => setGiving({})}>Give advance</Button>} />
      <Stats>
        <Stat tone="brand" label="Outstanding" value={tzs(open?.reduce((a, x) => a + Math.max(x.amount - x.spent, 0), 0) ?? 0)} />
        <Stat label="Open advances" value={num(open?.length ?? 0)} />
      </Stats>
      <Panel>
        <Table head={['Date', 'Staff', 'Purpose', 'Given', 'Spent', 'Returned', 'Status', '']} rows={data} error={error} empty="No advances yet.">
          {(a) => (
            <tr key={a.id}>
              <td className="text-muted">{day(a.created_at)}</td>
              <td className="font-medium text-ink">{a.staff}</td>
              <td className="text-muted">{a.purpose}</td>
              <td className="text-ink">{tzs(a.amount)}</td>
              <td className="text-muted">{tzs(a.spent)}</td>
              <td className="text-muted">{tzs(a.returned)}</td>
              <td><Badge tone={a.status === 'open' ? 'amber' : 'green'}>{a.status}</Badge></td>
              <td>{isAdmin && a.status === 'open' && <Button small variant="ghost" onClick={() => setSettling({ id: a.id, returned: Math.max(a.amount - a.spent, 0) })}>Settle</Button>}</td>
            </tr>
          )}
        </Table>
      </Panel>
      <FormModal
        title="Give advance"
        initial={giving}
        onClose={() => setGiving(null)}
        fields={[
          { name: 'user_id', label: 'Staff member', required: true, options: staff.data?.map((s) => ({ value: s.id, label: s.name })) ?? [] },
          { name: 'amount', label: 'Amount (TZS)', type: 'number', required: true },
          { name: 'purpose', label: 'Purpose', required: true },
        ]}
        onSubmit={async (v) => {
          await api('advances', v);
          reload();
        }}
      />
      <FormModal
        title="Settle advance"
        initial={settling}
        onClose={() => setSettling(null)}
        submitLabel="Settle"
        note="Record the receipts as expenses first, then enter the cash that came back."
        fields={[{ name: 'returned', label: 'Cash returned (TZS)', type: 'number', required: true }]}
        onSubmit={async (v) => {
          await api(`advances/${v.id}/settle`, v);
          reload();
        }}
      />
    </Page>
  );
}

export function Recurring() {
  const { data, error, reload } = useApi<any[]>('recurring');
  const payees = useApi<any[]>('payees');
  const [editing, setEditing] = useState<Record<string, any> | null>(null);
  const act = async (path: string, method: string, question: string) => {
    if (!confirm(question)) return;
    await api(path, method === 'POST' ? {} : undefined, method).catch((e) => alert(e.message));
    reload();
  };

  return (
    <Page>
      <PageHead title="Recurring bills" sub="Rent, salaries and other bills that come back" actions={<Button onClick={() => setEditing({ frequency: 'monthly', method: 'cash', next_due: isoDay() })}>Add bill</Button>} />
      <Panel>
        <Table head={['Bill', 'Category', 'Every', 'Next due', 'Amount', '']} rows={data} error={error} empty="No recurring bills yet.">
          {(r) => (
            <tr key={r.id}>
              <td className="font-medium text-ink">{r.name}<p className="text-xs font-normal text-muted">{r.payee}</p></td>
              <td className="text-muted">{r.category}</td>
              <td className="text-muted">{({ weekly: 'Week', monthly: 'Month', yearly: 'Year' } as Record<string, string>)[r.frequency]}</td>
              <td><Badge tone={r.due ? 'red' : 'gray'}>{r.due ? 'Due ' : ''}{day(r.next_due)}</Badge></td>
              <td className="text-ink">{tzs(r.amount)}</td>
              <td>
                <div className="flex justify-end gap-1.5">
                  <Button small onClick={() => act(`recurring/${r.id}/record`, 'POST', `Record ${tzs(r.amount)} for ${r.name} as paid today?`)}>Record payment</Button>
                  <Button small variant="ghost" onClick={() => setEditing({ ...r })}>Edit</Button>
                  <Button small variant="danger" onClick={() => act(`recurring/${r.id}`, 'DELETE', `Stop the recurring bill ${r.name}?`)}>Stop</Button>
                </div>
              </td>
            </tr>
          )}
        </Table>
      </Panel>
      <FormModal
        title={editing?.id ? 'Edit bill' : 'Add bill'}
        initial={editing}
        onClose={() => setEditing(null)}
        fields={[
          { name: 'name', label: 'Name', required: true },
          { name: 'category', label: 'Category', required: true, suggestions: EXPENSE_CATEGORIES, half: true },
          { name: 'amount', label: 'Amount (TZS)', type: 'number', required: true, half: true },
          { name: 'frequency', label: 'Every', required: true, half: true, options: [{ value: 'weekly', label: 'Week' }, { value: 'monthly', label: 'Month' }, { value: 'yearly', label: 'Year' }] },
          { name: 'next_due', label: 'Next due', type: 'date', required: true, half: true },
          { name: 'payee_id', label: 'Payee', half: true, options: payees.data?.map((p) => ({ value: p.id, label: p.name })) ?? [] },
          { name: 'method', label: 'Paid by', required: true, half: true, options: methodOptions },
        ]}
        onSubmit={async (v) => {
          await api(v.id ? `recurring/${v.id}` : 'recurring', v, v.id ? 'PUT' : 'POST');
          reload();
        }}
      />
    </Page>
  );
}

export function Payees() {
  const { data, error, reload } = useApi<any[]>('payees');
  const [editing, setEditing] = useState<Record<string, any> | null>(null);

  return (
    <Page>
      <PageHead title="Payees" sub="Who you pay for expenses" actions={<Button onClick={() => setEditing({ kind: 'Vendor' })}>Add payee</Button>} />
      <Panel>
        <Table head={['Name', 'Type', 'Phone', 'Paid so far', '']} rows={data} error={error} empty="No payees yet.">
          {(p) => (
            <tr key={p.id}>
              <td className="font-medium text-ink">{p.name}</td>
              <td className="text-muted">{p.kind}</td>
              <td className="text-muted">{p.phone ?? '—'}</td>
              <td className="text-ink">{tzs(p.paid_total)}</td>
              <td><Button small variant="ghost" onClick={() => setEditing({ ...p })}>Edit</Button></td>
            </tr>
          )}
        </Table>
      </Panel>
      <FormModal
        title={editing?.id ? 'Edit payee' : 'Add payee'}
        initial={editing}
        onClose={() => setEditing(null)}
        fields={[
          { name: 'name', label: 'Name', required: true },
          { name: 'kind', label: 'Type', required: true, suggestions: ['Vendor', 'Landlord', 'Utility', 'Government', 'Staff'] },
          { name: 'phone', label: 'Phone', type: 'tel' },
        ]}
        onSubmit={async (v) => {
          await api(v.id ? `payees/${v.id}` : 'payees', v, v.id ? 'PUT' : 'POST');
          reload();
        }}
      />
    </Page>
  );
}
