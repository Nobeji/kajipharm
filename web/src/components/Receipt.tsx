import { useSession } from '@/App';
import { Button } from '@/components/kit';
import type { Settings } from '@/lib/api';
import { dateTime, METHOD_LABEL, num, tzs } from '@/lib/format';
import { t } from '@/lib/i18n';

/* Names and settings are user input: escape before putting them in HTML */
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch);

/** Opens a print window. `body` must already be escaped. */
export function printHtml(title: string, body: string, narrow = true) {
  const w = window.open('', '_blank', `width=${narrow ? 380 : 800},height=700`);
  if (!w) return;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>body{font-family:${narrow ? 'ui-monospace,Menlo,Consolas,monospace' : 'system-ui,sans-serif'};font-size:${narrow ? 12 : 14}px;margin:16px;color:#000}h1{font-size:${narrow ? 15 : 22}px;text-align:center;margin:0 0 4px}
p{margin:2px 0}.c{text-align:center}table{width:100%;border-collapse:collapse;margin:8px 0}td,th{padding:3px 0;vertical-align:top;text-align:left}.r{text-align:right}
hr{border:0;border-top:1px dashed #000;margin:8px 0}.b{font-weight:700}</style></head><body>${body}</body></html>`);
  w.document.close();
  w.focus();
  w.print();
}

export const letterhead = (s: Settings) =>
  `<h1>${esc(s.name)}</h1><p class="c">${esc(s.address)}</p>${s.phone ? `<p class="c">${esc(s.phone)}</p>` : ''}${s.tin ? `<p class="c">TIN: ${esc(s.tin)}</p>` : ''}<hr>`;
export { esc };

export function ReceiptView({ sale, children }: { sale: any; children?: React.ReactNode }) {
  const { settings } = useSession();
  const lines = sale.items.map((it: any) => ({ ...it, label: `${it.name}${it.strength ? ` ${it.strength}` : ''}` }));
  const totals: [string, string][] = [
    ...(sale.discount > 0 ? ([[t("Subtotal"), num(sale.subtotal)], [t("Discount"), `-${num(sale.discount)}`]] as [string, string][]) : []),
    [t("TOTAL"), tzs(sale.total)],
    [t("Paid by"), METHOD_LABEL[sale.payment_method]],
    ...(sale.payment_ref ? ([[t("Reference"), sale.payment_ref]] as [string, string][]) : []),
    ...(sale.payment_method === 'cash' ? ([[t("Received"), num(sale.amount_tendered)], [t("Change"), num(sale.change_due)]] as [string, string][]) : []),
  ];
  const meta = [`${t('Receipt: ')}${sale.receipt_no}`, dateTime(sale.created_at), `${t('Served by: ')}${sale.cashier_name}`, ...(sale.customer_name ? [`${t('Customer: ')}${sale.customer_name}`] : []), ...(sale.status === 'voided' ? [t("*** VOIDED ***")] : [])];

  const html = () =>
    `${letterhead(settings)}${meta.map((m) => `<p>${esc(m)}</p>`).join('')}<hr><table>${lines
      .map((it: any) => `<tr><td>${esc(it.label)}<br>${it.quantity} x ${num(it.unit_price)}</td><td class="r">${num(it.line_total)}</td></tr>`)
      .join('')}</table><hr><table>${totals.map(([k, v]) => `<tr class="${k === t("TOTAL") ? 'b' : ''}"><td>${k}</td><td class="r">${esc(v)}</td></tr>`).join('')}</table><hr><p class="c">${esc(settings.receipt_footer)}</p>`;

  return (
    <div>
      <div className="rounded-2xl bg-[#f7f8fc] p-5 font-mono text-xs text-ink">
        <p className="text-center text-sm font-semibold">{settings.name}</p>
        <p className="text-center text-muted">{settings.address}</p>
        <div className="mt-3">{meta.map((m) => <p key={m}>{m}</p>)}</div>
        <div className="my-3 border-t border-dashed border-line" />
        {lines.map((it: any, i: number) => (
          <div key={i} className="flex justify-between gap-3 py-0.5">
            <span>{it.label} x{it.quantity}</span>
            <span>{num(it.line_total)}</span>
          </div>
        ))}
        <div className="my-3 border-t border-dashed border-line" />
        {totals.map(([k, v]) => (
          <div key={k} className={`flex justify-between ${k === t("TOTAL") ? 'text-sm font-semibold' : ''}`}><span>{k}</span><span>{v}</span></div>
        ))}
        <p className="mt-3 text-center text-muted">{settings.receipt_footer}</p>
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={() => printHtml(sale.receipt_no, html())}>{t("Print")}</Button>
        <Button
          variant="ghost"
          onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent([settings.name, ...meta, ...lines.map((it: any) => `${it.label} x${it.quantity}  ${num(it.line_total)}`), ...totals.map(([k, v]) => `${k}: ${v}`), settings.receipt_footer].join('\n'))}`, '_blank', 'noopener')}
        >
          {t("WhatsApp")}
        </Button>
        {children}
      </div>
    </div>
  );
}
