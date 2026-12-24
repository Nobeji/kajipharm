// Accounting and reports.
import { useState } from 'react';
import { Alert, BarChart, Button, Field, Page, PageHead, Panel, ShareBar, Stat, Stats, Table, Tabs } from '@/components/kit';
import { useApi } from '@/lib/api';
import { downloadCsv, isoDay, METHOD_LABEL, num, tzs } from '@/lib/format';

function usePeriod() {
  const [preset, setPreset] = useState<'today' | '7' | '30' | 'month' | 'custom'>('30');
  const [from, setFrom] = useState(isoDay(-29));
  const [to, setTo] = useState(isoDay());
  const choose = (p: typeof preset) => {
    setPreset(p);
    if (p === 'custom') return;
    setFrom(p === 'today' ? isoDay() : p === '7' ? isoDay(-6) : p === '30' ? isoDay(-29) : `${isoDay().slice(0, 7)}-01`);
    setTo(isoDay());
  };
  const picker = (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <Tabs value={preset} onChange={choose} options={[{ value: 'today', label: 'Today' }, { value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: 'month', label: 'This month' }, { value: 'custom', label: 'Custom' }]} />
      {preset === 'custom' && (
        <div className="grid grid-cols-2 gap-2">
          <Field label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Field label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      )}
    </div>
  );
  return { from, to, picker, query: from && to ? `from=${from}&to=${to}` : null };
}

export function Accounting() {
  const { from, to, picker, query } = usePeriod();
  const { data, error } = useApi(query && `reports/accounting?${query}`);
  const expenses = data?.expenses.reduce((a: number, e: any) => a + e.value, 0) ?? 0;
  const gross = data ? data.revenue - data.cogs : 0;
  const lines: [string, number, boolean?][] = data
    ? [['Sales', data.revenue], ['Cost of medicines sold', -data.cogs], ['Gross profit', gross, true], ...data.expenses.map((e: any) => [e.name, -e.value] as [string, number]), ['Net profit', gross - expenses, true]]
    : [];
  const totalIn = data?.moneyIn.reduce((a: number, m: any) => a + m.value, 0) ?? 0;

  return (
    <Page>
      <PageHead title="Accounting" sub="Profit and loss, money in and out, and what is owed" actions={<Button variant="ghost" disabled={!data} onClick={() => downloadCsv(`profit-and-loss-${from}-${to}.csv`, lines.map(([item, amount]) => ({ item, amount })))}>Export CSV</Button>} />
      {picker}
      {error && <Alert>{error}</Alert>}
      {data && (
        <>
          <Stats>
            <Stat tone="brand" label="Net profit" value={tzs(gross - expenses)} />
            <Stat label="Stock value (cost)" value={tzs(data.stock_value)} />
            <Stat label="Customers owe you" value={tzs(data.receivable)} />
            <Stat label="You owe suppliers" value={tzs(data.payable)} />
          </Stats>
          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Profit and loss">
              <dl className="divide-y divide-line/70 text-sm">
                {lines.map(([label, value, strong]) => (
                  <div key={label} className={`flex justify-between gap-3 py-3 ${strong ? 'font-semibold text-ink' : 'text-muted'}`}>
                    <dt>{label}</dt>
                    <dd className={value < 0 && strong ? 'text-red-600' : ''}>{value < 0 ? `(${num(-value)})` : num(value)}</dd>
                  </div>
                ))}
              </dl>
            </Panel>
            <div className="space-y-6">
              <Panel title="Money received">
                <ShareBar parts={data.moneyIn.map((m: any) => ({ label: `${METHOD_LABEL[m.method]} · ${tzs(m.value)}`, value: m.value }))} />
              </Panel>
              <Panel title="Cash flow">
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between"><dt className="text-muted">Money received</dt><dd className="text-emerald-700">{tzs(totalIn)}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">Expenses paid</dt><dd className="text-red-600">{tzs(data.moneyOut.expenses)}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">Paid on purchases made</dt><dd className="text-red-600">{tzs(data.moneyOut.purchases)}</dd></div>
                  <div className="flex justify-between border-t border-line pt-2 font-semibold"><dt>Net</dt><dd>{tzs(totalIn - data.moneyOut.expenses - data.moneyOut.purchases)}</dd></div>
                </dl>
              </Panel>
            </div>
          </div>
        </>
      )}
    </Page>
  );
}

export function Reports() {
  const { from, to, picker, query } = usePeriod();
  const { data, error } = useApi(query && `reports/summary?${query}`);

  return (
    <Page>
      <PageHead title="Reports" sub="Sales and profit by day, medicine, staff and category" actions={<Button variant="ghost" disabled={!data?.sales.length} onClick={() => downloadCsv(`sales-report-${from}-${to}.csv`, data.sales)}>Export CSV</Button>} />
      {picker}
      {error && <Alert>{error}</Alert>}
      {data && (
        <>
          <Stats>
            <Stat tone="brand" label="Sales" value={tzs(data.totals.revenue)} />
            <Stat label="Gross profit" value={tzs(data.totals.profit)} />
            <Stat label="Receipts" value={num(data.totals.count)} />
            <Stat label="Discounts given" value={tzs(data.totals.discount)} />
          </Stats>
          <Panel title="Sales by day">
            <BarChart data={data.days.map((d: any) => ({ label: d.day.slice(5), value: d.value }))} format={tzs} />
          </Panel>
          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="By category"><ShareBar parts={data.categories.map((c: any) => ({ label: c.name, value: c.value }))} /></Panel>
            <Panel title="By payment method"><ShareBar parts={data.methods.map((m: any) => ({ label: METHOD_LABEL[m.method], value: m.value }))} /></Panel>
          </div>
          <Panel title="Best selling medicines">
            <Table head={['Medicine', 'Sold', 'Sales', 'Profit']} rows={data.products as any[]} empty="No sales in this period.">
              {(p) => <tr key={p.name + p.revenue}><td className="text-ink">{p.name}</td><td className="text-muted">{num(p.qty)}</td><td className="text-ink">{tzs(p.revenue)}</td><td className="text-emerald-700">{tzs(p.profit)}</td></tr>}
            </Table>
          </Panel>
          <Panel title="By staff">
            <Table head={['Staff', 'Receipts', 'Sales']} rows={data.cashiers as any[]} empty="No sales in this period.">
              {(c) => <tr key={c.name}><td className="text-ink">{c.name}</td><td className="text-muted">{num(c.count)}</td><td className="text-ink">{tzs(c.revenue)}</td></tr>}
            </Table>
          </Panel>
        </>
      )}
    </Page>
  );
}
