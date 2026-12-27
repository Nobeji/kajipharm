// Expenses, approvals, budgets, advances, recurring bills and payees.
import { useState } from 'react';
import { useSession } from '@/App';
import { Alert, Badge, Button, Field, FormModal, Page, PageHead, Panel, Stat, Stats, Table, type FieldSpec } from '@/components/kit';
import { api, useApi } from '@/lib/api';
import { day, EXPENSE_CATEGORIES, isoDay, METHOD_LABEL, num, PAY_METHODS, thisMonth, tzs } from '@/lib/format';
import { t } from '@/lib/i18n';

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
      <PageHead title={t("Expenses")} sub={user.role === 'admin' ? t("Everything the pharmacy spends") : t("What you have spent. An admin approves it.")} actions={<Button onClick={() => setAdding({ spent_on: isoDay(), method: 'cash' })}>{t("Add expense")}</Button>} />
      <Stats>
        <Stat tone="brand" label={t("Approved this month")} value={tzs(sum(month?.filter((e) => e.status === 'approved')))} />
        <Stat label={t("Waiting for approval")} value={tzs(sum(expenses.data?.filter((e) => e.status === 'pending')))} />
        <Stat label={t("Entries this month")} value={num(month?.length ?? 0)} />
      </Stats>
      <Panel>
        <Table head={[t("Date"), t("Category"), t("Payee"), t("Note"), t("By"), t("Status"), t("Amount")]} rows={expenses.data} error={expenses.error} empty={t("No expenses yet.")}>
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
        title={t("Add expense")}
        initial={adding}
        onClose={() => setAdding(null)}
        fields={[
          { name: 'spent_on', label: t("Date"), type: 'date', required: true, half: true },
          { name: 'amount', label: t("Amount (TZS)"), type: 'number', required: true, half: true },
          { name: 'category', label: t("Category"), required: true, suggestions: EXPENSE_CATEGORIES },
          { name: 'payee_id', label: t("Payee"), options: payees.data?.map((p) => ({ value: p.id, label: p.name })) ?? [], half: true },
          { name: 'method', label: t("Paid by"), required: true, options: methodOptions, half: true },
          ...(openAdvances.length ? [{ name: 'advance_id', label: t("Paid from an advance"), options: openAdvances.map((a) => ({ value: a.id, label: `${a.staff}: ${a.purpose} (${tzs(a.amount)})` })) } as FieldSpec] : []),
          { name: 'note', label: t("Note") },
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
      <PageHead title={t("Approvals")} sub={t("Expenses your staff recorded")} />
      {problem && <Alert>{problem}</Alert>}
      <Panel title={t("Waiting for you")}>
        <Table head={[t("Date"), t("By"), t("Category"), t("Note"), t("Amount"), '']} rows={pending} error={error} empty={t("Nothing to approve.")}>
          {(e) => (
            <tr key={e.id}>
              <td className="text-muted">{day(e.spent_on)}</td>
              <td className="text-ink">{e.by_name}</td>
              <td className="text-ink">{e.category}{e.payee && <span className="text-muted"> · {e.payee}</span>}</td>
              <td className="text-muted">{e.note}</td>
              <td className="font-medium text-ink">{tzs(e.amount)}</td>
              <td>
                <div className="flex justify-end gap-1.5">
                  <Button small onClick={() => decide(e.id, 'approved')}>{t("Approve")}</Button>
                  <Button small variant="danger" onClick={() => decide(e.id, 'rejected')}>{t("Reject")}</Button>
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
      <PageHead title={t("Budgets")} sub={t("Plan spending per category and compare it with approved expenses")} actions={<Button onClick={() => setEditing({ month })}>{t("Set budget")}</Button>} />
      <div className="max-w-xs"><Field label={t("Month")} type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></div>
      <Stats>
        <Stat tone="brand" label={t("Budgeted")} value={tzs(data?.reduce((a, b) => a + (b.budget ?? 0), 0) ?? 0)} />
        <Stat label={t("Spent")} value={tzs(sum(data, 'spent'))} />
      </Stats>
      <Panel>
        <Table head={[t("Category"), t("Used"), t("Spent"), t("Budget"), '']} rows={data} error={error} empty={t("No budgets for this month.")}>
          {(b) => {
            const used = b.budget ? (b.spent / b.budget) * 100 : null;
            return (
              <tr key={b.category}>
                <td className="font-medium text-ink">{b.category}</td>
                <td className="w-1/3">
                  {used === null ? <Badge tone="gray">{t("No budget")}</Badge> : (
                    <div className="h-2 overflow-hidden rounded-full bg-[#f1f2f6]" title={`${Math.round(used)}%`}>
                      <div className={`h-full rounded-full ${used > 100 ? 'bg-red-600' : 'bg-brand-600'}`} style={{ width: `${Math.min(used, 100)}%` }} />
                    </div>
                  )}
                </td>
                <td className={used && used > 100 ? 'text-red-600' : 'text-ink'}>{tzs(b.spent)}</td>
                <td className="text-muted">{b.budget === null ? '—' : tzs(b.budget)}</td>
                <td><Button small variant="ghost" onClick={() => setEditing({ month, category: b.category, amount: b.budget ?? '' })}>{t("Set")}</Button></td>
              </tr>
            );
          }}
        </Table>
      </Panel>
      <FormModal
        title={t("Set budget")}
        initial={editing}
        onClose={() => setEditing(null)}
        fields={[
          { name: 'month', label: t("Month"), type: 'month', required: true },
          { name: 'category', label: t("Category"), required: true, suggestions: EXPENSE_CATEGORIES },
          { name: 'amount', label: t("Budget (TZS)"), type: 'number', required: true },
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
      <PageHead title={t("Advances")} sub={t("Cash given to staff to spend, cleared with expenses and returns")} actions={isAdmin && <Button onClick={() => setGiving({})}>{t("Give advance")}</Button>} />
      <Stats>
        <Stat tone="brand" label={t("Outstanding")} value={tzs(open?.reduce((a, x) => a + Math.max(x.amount - x.spent, 0), 0) ?? 0)} />
        <Stat label={t("Open advances")} value={num(open?.length ?? 0)} />
      </Stats>
      <Panel>
        <Table head={[t("Date"), t("Staff"), t("Purpose"), t("Given"), t("Spent"), t("Returned"), t("Status"), '']} rows={data} error={error} empty={t("No advances yet.")}>
          {(a) => (
            <tr key={a.id}>
              <td className="text-muted">{day(a.created_at)}</td>
              <td className="font-medium text-ink">{a.staff}</td>
              <td className="text-muted">{a.purpose}</td>
              <td className="text-ink">{tzs(a.amount)}</td>
              <td className="text-muted">{tzs(a.spent)}</td>
              <td className="text-muted">{tzs(a.returned)}</td>
              <td><Badge tone={a.status === 'open' ? 'amber' : 'green'}>{a.status}</Badge></td>
              <td>{isAdmin && a.status === 'open' && <Button small variant="ghost" onClick={() => setSettling({ id: a.id, returned: Math.max(a.amount - a.spent, 0) })}>{t("Settle")}</Button>}</td>
            </tr>
          )}
        </Table>
      </Panel>
      <FormModal
        title={t("Give advance")}
        initial={giving}
        onClose={() => setGiving(null)}
        fields={[
          { name: 'user_id', label: t("Staff member"), required: true, options: staff.data?.map((s) => ({ value: s.id, label: s.name })) ?? [] },
          { name: 'amount', label: t("Amount (TZS)"), type: 'number', required: true },
          { name: 'purpose', label: t("Purpose"), required: true },
        ]}
        onSubmit={async (v) => {
          await api('advances', v);
          reload();
        }}
      />
      <FormModal
        title={t("Settle advance")}
        initial={settling}
        onClose={() => setSettling(null)}
        submitLabel={t("Settle")}
        note={t("Record the receipts as expenses first, then enter the cash that came back.")}
        fields={[{ name: 'returned', label: t("Cash returned (TZS)"), type: 'number', required: true }]}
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
      <PageHead title={t("Recurring bills")} sub={t("Rent, salaries and other bills that come back")} actions={<Button onClick={() => setEditing({ frequency: 'monthly', method: 'cash', next_due: isoDay() })}>{t("Add bill")}</Button>} />
      <Panel>
        <Table head={[t("Bill"), t("Category"), t("Every"), t("Next due"), t("Amount"), '']} rows={data} error={error} empty={t("No recurring bills yet.")}>
          {(r) => (
            <tr key={r.id}>
              <td className="font-medium text-ink">{r.name}<p className="text-xs font-normal text-muted">{r.payee}</p></td>
              <td className="text-muted">{r.category}</td>
              <td className="text-muted">{({ weekly: t("Week"), monthly: t("Month"), yearly: t("Year") } as Record<string, string>)[r.frequency]}</td>
              <td><Badge tone={r.due ? 'red' : 'gray'}>{r.due ? t("Due ") : ''}{day(r.next_due)}</Badge></td>
              <td className="text-ink">{tzs(r.amount)}</td>
              <td>
                <div className="flex justify-end gap-1.5">
                  <Button small onClick={() => act(`recurring/${r.id}/record`, 'POST', `${t('Record ')}${tzs(r.amount)}${t(' for ')}${r.name}${t(' as paid today?')}`)}>{t("Record payment")}</Button>
                  <Button small variant="ghost" onClick={() => setEditing({ ...r })}>{t("Edit")}</Button>
                  <Button small variant="danger" onClick={() => act(`recurring/${r.id}`, 'DELETE', `${t('Stop the recurring bill ')}${r.name}?`)}>{t("Stop")}</Button>
                </div>
              </td>
            </tr>
          )}
        </Table>
      </Panel>
      <FormModal
        title={editing?.id ? t("Edit bill") : t("Add bill")}
        initial={editing}
        onClose={() => setEditing(null)}
        fields={[
          { name: 'name', label: t("Name"), required: true },
          { name: 'category', label: t("Category"), required: true, suggestions: EXPENSE_CATEGORIES, half: true },
          { name: 'amount', label: t("Amount (TZS)"), type: 'number', required: true, half: true },
          { name: 'frequency', label: t("Every"), required: true, half: true, options: [{ value: 'weekly', label: t("Week") }, { value: 'monthly', label: t("Month") }, { value: 'yearly', label: t("Year") }] },
          { name: 'next_due', label: t("Next due"), type: 'date', required: true, half: true },
          { name: 'payee_id', label: t("Payee"), half: true, options: payees.data?.map((p) => ({ value: p.id, label: p.name })) ?? [] },
          { name: 'method', label: t("Paid by"), required: true, half: true, options: methodOptions },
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
      <PageHead title={t("Payees")} sub={t("Who you pay for expenses")} actions={<Button onClick={() => setEditing({ kind: t("Vendor") })}>{t("Add payee")}</Button>} />
      <Panel>
        <Table head={[t("Name"), t("Type"), t("Phone"), t("Paid so far"), '']} rows={data} error={error} empty={t("No payees yet.")}>
          {(p) => (
            <tr key={p.id}>
              <td className="font-medium text-ink">{p.name}</td>
              <td className="text-muted">{p.kind}</td>
              <td className="text-muted">{p.phone ?? '—'}</td>
              <td className="text-ink">{tzs(p.paid_total)}</td>
              <td><Button small variant="ghost" onClick={() => setEditing({ ...p })}>{t("Edit")}</Button></td>
            </tr>
          )}
        </Table>
      </Panel>
      <FormModal
        title={editing?.id ? t("Edit payee") : t("Add payee")}
        initial={editing}
        onClose={() => setEditing(null)}
        fields={[
          { name: 'name', label: t("Name"), required: true },
          { name: 'kind', label: t("Type"), required: true, suggestions: [t("Vendor"), t("Landlord"), t("Utility"), t("Government"), t("Staff")] },
          { name: 'phone', label: t("Phone"), type: 'tel' },
        ]}
        onSubmit={async (v) => {
          await api(v.id ? `payees/${v.id}` : 'payees', v, v.id ? 'PUT' : 'POST');
          reload();
        }}
      />
    </Page>
  );
}
