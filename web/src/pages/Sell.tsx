import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Alert, Button, FormModal, Modal } from '@/components/kit';
import { ReceiptView } from '@/components/Receipt';
import { api, useApi, type Customer, type Medicine } from '@/lib/api';
import { METHOD_LABEL, num, PAY_METHODS, tzs } from '@/lib/format';
import { t } from '@/lib/i18n';

const small = 'mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand-500';
const digits = (v: string) => v.replace(/\D/g, '');

export default function Sell() {
  const medicines = useApi<{ medicines: Medicine[] }>('medicines');
  const customers = useApi<Customer[]>('customers');
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [cart, setCart] = useState<Record<number, number>>({});
  const [discount, setDiscount] = useState('');
  const [method, setMethod] = useState('cash');
  const [customerId, setCustomerId] = useState('');
  const [received, setReceived] = useState('');
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<any>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [newCustomer, setNewCustomer] = useState<Record<string, any> | null>(null);

  const products = medicines.data?.medicines ?? [];
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const categories = [...new Set(products.map((p) => p.category))].sort();
  const needle = query.trim().toLowerCase();
  const visible = products.filter(
    (p) => (!category || p.category === category) && (!needle || p.name.toLowerCase().includes(needle) || p.generic_name?.toLowerCase().includes(needle) || p.barcode?.includes(needle)),
  );

  const lines = Object.entries(cart)
    .map(([id, qty]) => ({ product: byId.get(Number(id))!, qty }))
    .filter((l) => l.product);
  const itemCount = lines.reduce((a, l) => a + l.qty, 0);
  const subtotal = lines.reduce((a, l) => a + l.qty * l.product.price, 0);
  const discountValue = Math.min(Number(discount) || 0, subtotal);
  const total = subtotal - discountValue;
  const change = method === 'cash' && received && Number(received) >= total ? Number(received) - total : 0;

  const add = (p: Medicine, delta = 1) => {
    setError('');
    setCart((c) => {
      const next = Math.min(Math.max((c[p.id] ?? 0) + delta, 0), p.sellable);
      const copy = { ...c };
      if (next === 0) delete copy[p.id];
      else copy[p.id] = next;
      return copy;
    });
  };

  // A barcode scanner types the code and presses Enter
  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const hit = products.find((p) => p.barcode === query.trim()) ?? (visible.length === 1 ? visible[0] : undefined);
    if (hit && hit.sellable > 0) {
      add(hit);
      setQuery('');
    }
  };

  const complete = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api('sales', {
        items: lines.map((l) => ({ medicine_id: l.product.id, quantity: l.qty })),
        discount: discountValue,
        customer_id: customerId || null,
        payment: { method, reference, amount_tendered: method === 'cash' && received ? Number(received) : undefined },
      });
      setReceipt(res.receipt);
      setCartOpen(false);
      setCart({});
      medicines.reload();
      customers.reload();
    } catch (e: any) {
      setError(e.message);
    }
    setBusy(false);
  };

  const reset = () => {
    setReceipt(null);
    setDiscount('');
    setReceived('');
    setReference('');
    setCustomerId('');
    setMethod('cash');
    searchRef.current?.focus();
  };

  const cartPanel = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between">
        <h2 className="text-base font-medium text-ink">{t("Cart")}</h2>
        {itemCount > 0 && (
          <div className="flex items-center gap-3 text-xs text-muted">
            <span>{num(itemCount)} {itemCount === 1 ? 'item' : 'items'}</span>
            <button type="button" onClick={() => setCart({})} className="font-medium text-red-600 hover:underline">{t("Clear")}</button>
          </div>
        )}
      </div>

      <div className="mt-4 min-h-[72px] flex-1 space-y-2 overflow-y-auto">
        {lines.length === 0 && <p className="py-10 text-center text-sm text-muted">{t("Scan or tap a medicine to add it.")}</p>}
        <AnimatePresence initial={false}>
          {lines.map(({ product, qty }) => (
            <motion.div key={product.id} layout initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} className="flex items-center gap-2 rounded-2xl bg-[#f7f8fc] p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-ink">{product.name} {product.strength}</p>
                <p className="text-xs text-muted">{tzs(product.price)}</p>
              </div>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => add(product, -1)} aria-label={`${t('One less ')}${product.name}`} className="grid h-8 w-8 place-items-center rounded-full bg-white text-ink shadow-sm hover:text-brand-600">−</button>
                <input
                  aria-label={`${t('Quantity of ')}${product.name}`}
                  inputMode="numeric"
                  value={qty}
                  onChange={(e) => add(product, (Number(digits(e.target.value)) || 1) - qty)}
                  className="w-10 bg-transparent text-center text-sm font-medium outline-none"
                />
                <button type="button" onClick={() => add(product, 1)} disabled={qty >= product.sellable} aria-label={`${t('One more ')}${product.name}`} className="grid h-8 w-8 place-items-center rounded-full bg-white text-ink shadow-sm hover:text-brand-600 disabled:opacity-40">+</button>
              </div>
              <p className="w-16 text-right text-sm font-medium text-ink">{num(qty * product.price)}</p>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <div className="mt-4 shrink-0 space-y-3 border-t border-line pt-4">
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs text-muted">
            <span className="flex justify-between">{t("Customer")} <button type="button" onClick={() => setNewCustomer({})} className="font-medium text-brand-600 hover:underline">{t("+ New")}</button></span>
            <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className={small}>
              <option value="">{t("Walk-in")}</option>
              {customers.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="text-xs text-muted">
            {t("Discount (TZS)")}
            <input inputMode="numeric" value={discount} onChange={(e) => setDiscount(digits(e.target.value))} placeholder="0" className={small} />
          </label>
        </div>

        <div>
          <p className="text-xs text-muted">{t("Payment method")}</p>
          <div className="mt-1 grid grid-cols-3 gap-1.5">
            {[...PAY_METHODS, 'credit'].map((m) => (
              <button key={m} type="button" onClick={() => setMethod(m)} className={`rounded-xl px-2 py-2 text-xs font-medium transition ${method === m ? 'bg-brand-600 text-white' : 'border border-line bg-white text-ink hover:border-brand-400'}`}>
                {METHOD_LABEL[m]}
              </button>
            ))}
          </div>
        </div>

        {method === 'cash' && (
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-muted">
              {t("Cash received")}
              <input inputMode="numeric" value={received} onChange={(e) => setReceived(digits(e.target.value))} placeholder={String(total)} className={small} />
            </label>
            <div className="text-xs text-muted">
              {t("Change")}
              <p className="mt-1 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">{tzs(change)}</p>
            </div>
          </div>
        )}
        {method !== 'cash' && method !== 'credit' && (
          <label className="block text-xs text-muted">
            {t("Transaction reference (optional)")}
            <input value={reference} onChange={(e) => setReference(e.target.value)} className={small} />
          </label>
        )}
        {method === 'credit' && !customerId && <p className="text-xs text-amber-700">{t("Choose a customer to sell on credit.")}</p>}
        {lines.some((l) => l.product.requires_prescription) && <p className="text-xs text-amber-700">{t("Check the prescription before completing this sale.")}</p>}
        {error && <Alert>{error}</Alert>}

        <div className="flex items-end justify-between">
          <div className="text-xs text-muted">
            {discountValue > 0 && <p>{t("Subtotal:")} {tzs(subtotal)}</p>}
            <p>{t("Total")}</p>
          </div>
          <p className="text-2xl font-semibold tracking-tight text-ink">{tzs(total)}</p>
        </div>
        <button
          type="button"
          disabled={busy || lines.length === 0 || (method === 'credit' && !customerId)}
          onClick={complete}
          className="w-full rounded-full bg-brand-600 py-3.5 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(15,118,110,0.30)] transition hover:bg-brand-700 disabled:opacity-50"
        >
          {busy ? t("Saving...") : t("Complete sale")}
        </button>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          <div className="relative">
            <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input ref={searchRef} autoFocus value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onSearchKey} placeholder={t("Search medicine or scan barcode...")} aria-label={t("Search medicine")} className="w-full rounded-2xl border border-line bg-white py-3.5 pl-12 pr-4 text-sm text-ink outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100" />
          </div>

          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {[null, ...categories].map((c) => (
              <button key={c ?? 'all'} type="button" onClick={() => setCategory(c)} className={`shrink-0 rounded-full px-4 py-2 text-sm transition ${category === c ? 'bg-brand-600 text-white' : 'border border-line bg-white text-muted hover:text-ink'}`}>
                {c ?? t("All")}
              </button>
            ))}
          </div>

          {medicines.error && <div className="mt-4"><Alert>{medicines.error}</Alert></div>}
          <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3 pb-24 lg:pb-0">
            {visible.map((p) => {
              const inCart = cart[p.id] ?? 0;
              const out = p.sellable <= 0;
              return (
                <motion.button
                  key={p.id}
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  disabled={out || inCart >= p.sellable}
                  onClick={() => add(p)}
                  className={`relative flex h-full flex-col rounded-2xl border bg-white p-4 text-left transition ${inCart ? 'border-brand-500 ring-2 ring-brand-100' : 'border-line hover:border-brand-400'} disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  {inCart > 0 && <span className="absolute right-3 top-3 grid h-6 min-w-6 place-items-center rounded-full bg-brand-600 px-1.5 text-xs font-semibold text-white">{inCart}</span>}
                  <span className="pr-6 text-sm font-medium leading-snug text-ink">{p.name} {p.strength}</span>
                  <span className="mt-0.5 text-xs text-muted">{[p.generic_name, p.form].filter(Boolean).join(' · ')}</span>
                  <span className="mt-auto pt-3 text-base font-semibold text-brand-700">{tzs(p.price)}</span>
                  <span className={`text-xs ${out ? 'text-red-600' : 'text-muted'}`}>{out ? (p.total_quantity > 0 ? t("Expired stock only") : t("Out of stock")) : `${num(p.sellable)}${t(' in stock')}`}</span>
                </motion.button>
              );
            })}
          </div>
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-24 h-[calc(100vh-8rem)] overflow-y-auto rounded-3xl border border-line bg-white p-5">{cartPanel}</div>
        </aside>
      </div>

      {/* Phone: a bar at the bottom opens the cart */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 p-3 backdrop-blur lg:hidden">
        <button type="button" onClick={() => setCartOpen(true)} className="flex w-full items-center justify-between rounded-full bg-brand-600 px-5 py-3.5 text-sm font-semibold text-white">
          <span>{t("Cart (")}{num(itemCount)})</span>
          <span>{tzs(total)}</span>
        </button>
      </div>
      <Modal open={cartOpen} title={t("Checkout")} onClose={() => setCartOpen(false)}>{cartPanel}</Modal>

      <Modal open={receipt !== null} title={t("Sale complete")} onClose={reset}>
        {receipt && <ReceiptView sale={receipt}><Button onClick={reset}>{t("New sale")}</Button></ReceiptView>}
      </Modal>

      <FormModal
        title={t("New customer")}
        initial={newCustomer}
        onClose={() => setNewCustomer(null)}
        fields={[{ name: 'name', label: t("Name"), required: true }, { name: 'phone', label: t("Phone"), type: 'tel' }]}
        onSubmit={async (v) => {
          const c = await api('customers', v);
          customers.reload();
          setCustomerId(String(c.id));
        }}
      />
    </div>
  );
}
