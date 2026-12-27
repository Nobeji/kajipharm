import { Link } from 'react-router-dom';
import { useSession } from '@/App';
import { Alert, Badge, BarChart, Page, PageHead, Panel, ShareBar, Stat, Stats } from '@/components/kit';
import { useApi } from '@/lib/api';
import { day, dateTime, METHOD_LABEL, num, tzs } from '@/lib/format';
import { t } from '@/lib/i18n';

export default function Dashboard() {
  const { user } = useSession();
  const { data, error } = useApi('reports/dashboard');
  if (error) return <Page><Alert>{error}</Alert></Page>;
  if (!data) return <Page><p className="text-sm text-muted">{t("Loading...")}</p></Page>;
  const { today } = data;
  const change = today.yesterday ? Math.round(((today.revenue - today.yesterday) / today.yesterday) * 100) : null;
  const link = 'text-xs font-medium text-brand-600 hover:underline';

  return (
    <Page>
      <PageHead
        title={t("Dashboard")}
        sub={user.role === 'cashier' ? t("Your sales and the stock to watch") : t("How the pharmacy is doing today")}
        actions={<Link to="/sell" className="rounded-full bg-brand-600 px-5 py-2.5 text-sm font-medium text-white shadow-[0_6px_18px_rgba(15,118,110,0.28)] hover:bg-brand-700">{t("New sale")}</Link>}
      />
      <Stats>
        <Stat tone="brand" label={t("Sales today")} value={tzs(today.revenue)} hint={change !== null && <span>{change >= 0 ? '▲' : '▼'} {Math.abs(change)}{t("% vs yesterday")}</span>} />
        {today.profit !== null ? <Stat label={t("Gross profit today")} value={tzs(today.profit)} /> : <Stat label={t("Yesterday")} value={tzs(today.yesterday)} />}
        <Stat label={t("Receipts today")} value={num(today.count)} />
        <Stat label={t("Average receipt")} value={tzs(today.count ? today.revenue / today.count : 0)} />
      </Stats>

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel title={t("Sales, last 14 days")} className="xl:col-span-2">
          <BarChart data={data.series.map((s: any) => ({ label: s.day.slice(8), value: s.value }))} format={tzs} />
        </Panel>
        <Panel title={t("How customers paid (30 days)")}>
          <ShareBar parts={data.methods.map((m: any) => ({ label: METHOD_LABEL[m.method], value: m.value }))} />
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-4">
        <Panel title={t("Top medicines")}>
          {!data.top.length && <p className="text-sm text-muted">{t("No sales yet.")}</p>}
          <ul className="space-y-3">
            {data.top.map((p: any, i: number) => (
              <li key={p.name + i} className="flex items-center gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-50 text-xs font-semibold text-brand-600">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-ink">{p.name}</p>
                  <p className="text-xs text-muted">{num(p.qty)} {t("sold ·")} {tzs(p.revenue)}</p>
                </div>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title={t("Low stock")} action={<Link to="/stock" className={link}>{t("Stock")}</Link>}>
          {!data.low.length && <p className="text-sm text-muted">{t("Everything is above its reorder level.")}</p>}
          <ul className="space-y-3">
            {data.low.map((p: any, i: number) => (
              <li key={p.name + i} className="flex items-center justify-between gap-2">
                <p className="truncate text-sm text-ink">{p.name}</p>
                <Badge tone={p.on_hand <= 0 ? 'red' : 'amber'}>{p.on_hand <= 0 ? t("Out") : `${num(p.on_hand)}${t(' left')}`}</Badge>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title={t("Expiring stock")} action={<Link to="/stock" className={link}>{t("Review")}</Link>}>
          {!data.expiring.length && <p className="text-sm text-muted">{t("No stock is close to expiry.")}</p>}
          <ul className="space-y-3">
            {data.expiring.map((b: any) => (
              <li key={b.name + b.batch_number} className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm text-ink">{b.name}</p>
                  <p className="text-xs text-muted">{b.batch_number} · {day(b.expiry_date)}</p>
                </div>
                <Badge tone={b.days_left < 0 ? 'red' : 'amber'}>{b.days_left < 0 ? t("Expired") : `${b.days_left}d`}</Badge>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title={t("Recent sales")} action={<Link to="/sales" className={link}>{t("All sales")}</Link>}>
          {!data.recent.length && <p className="text-sm text-muted">{t("No sales yet.")}</p>}
          <ul className="space-y-3">
            {data.recent.map((s: any) => (
              <li key={s.id} className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm text-ink">{s.receipt_no}</p>
                  <p className="text-xs text-muted">{dateTime(s.created_at)} · {METHOD_LABEL[s.payment_method]}</p>
                </div>
                <span className="whitespace-nowrap text-sm font-medium text-ink">{num(s.total)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </Page>
  );
}
