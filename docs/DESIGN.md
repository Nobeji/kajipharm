# KAJIPharm POS — Mobile UI Design Spec
**Product:** KAJIPharm Pharmacy POS & Inventory (Dar es Salaam, Tanzania)  
**Platform:** React Native (Expo, TypeScript) — iOS & Android  
**Design goal:** One-handed counter speed, zero clutter, clinical trust.

---

## 1. Design Principles
- **Speed first:** Primary actions (search, add to cart, checkout) live in the thumb zone (bottom 60% of screen).
- **Zero clutter:** One primary action per screen. Secondary actions behind contextual menus.
- **Clinical trust:** Clean surfaces, high contrast, clear status color semantics.
- **FEFO by default:** Earliest-expiring batch is surfaced and auto-selected; expiry risk is always visible.
- **Offline-safe:** Sync/status is visible but never blocks a sale.

---

## 2. Design Tokens

Source of truth: `mobile/src/theme/tokens.ts`

### 2.1 Color Palette (clinical, trustworthy)
| Token | Value | Use |
|---|---|---|
| `bg` | `#F8FAFC` | App background (crisp off-white/slate) |
| `surface` | `#FFFFFF` | Cards, sheets, inputs |
| `surfaceAlt` | `#F1F5F9` | Secondary surfaces, table rows |
| `border` | `#E2E8F0` | Dividers, card borders |
| `borderStrong` | `#CBD5E1` | Input borders |
| `text` | `#0F172A` | Primary text |
| `textMuted` | `#475569` | Secondary text |
| `textSubtle` | `#64748B` | Hints, metadata |
| `primary` | `#0F766E` | Deep teal — primary actions, brand |
| `primaryDark` | `#115E59` | Pressed/active primary |
| `primarySoft` | `#CCFBF1` | Tinted primary backgrounds |
| `mint` | `#ECFDF5` | Soft mint accent surface |
| `mintAccent` | `#5EEAD4` | Highlights, active indicators |
| `success` | `#059669` | Positive/in-stock |
| `warning` | `#D97706` | Amber — near-expiry, low stock |
| `warningSoft` | `#FEF3C7` | Warning background |
| `danger` | `#DC2626` | Crimson — expired/out-of-stock |
| `dangerSoft` | `#FEE2E2` | Danger background |
| `info` | `#0284C7` | Informational |
| `white` | `#FFFFFF` | Text on primary |
| `overlay` | `rgba(15, 23, 42, 0.45)` | Modal scrim |

**Semantic mapping:**
- Expired / out of stock / destructive: `danger` on `dangerSoft`
- Near expiry (<= 30 days) / low stock: `warning` on `warningSoft`
- Healthy / in stock / paid: `success` / `primary` on `mint`
- Admin-only profit: `primary` accent with subtle `mint` background

### 2.2 Spacing (4pt grid)
| Token | Value |
|---|---:|
| `xs` | 4 |
| `sm` | 8 |
| `md` | 12 |
| `lg` | 16 |
| `xl` | 20 |
| `2xl` | 24 |
| `3xl` | 32 |
| `4xl` | 40 |

### 2.3 Typography Scale
Font: system default (San Francisco iOS / Roboto Android) for maximum legibility and performance. Use `fontWeight` for hierarchy.

| Token | Size | Line | Weight | Use |
|---|---:|---:|---:|---|
| `display` | 28 | 34 | 700 | Screen totals (TZS amount) |
| `h1` | 22 | 28 | 700 | Screen titles |
| `h2` | 18 | 24 | 700 | Section titles, card values |
| `h3` | 16 | 22 | 600 | Row titles, product names |
| `body` | 15 | 22 | 400 | Default body |
| `bodyMedium` | 15 | 22 | 500 | Emphasized body |
| `small` | 13 | 18 | 400 | Metadata, labels |
| `smallMedium` | 13 | 18 | 600 | Badges, chips |
| `caption` | 11 | 14 | 500 | Tiny labels |

**Money formatting:** TZS values use `display`/`h2` with tabular-nums feel; always show `TZS` prefix (e.g., `TZS 1,250,000`).

### 2.4 Border Radii
| Token | Value | Use |
|---|---:|---|
| `sm` | 6 | Badges/pills |
| `md` | 10 | Inputs, small buttons |
| `lg` | 14 | Cards |
| `xl` | 20 | Sheets, modals |
| `pill` | 999 | Status pills |

### 2.5 Shadows / Elevation
| Token | Spec | Use |
|---|---|---|
| `card` | y:1 blur:3 opacity:0.06 elevation:2 | Metric cards, list cards |
| `float` | y:4 blur:12 opacity:0.10 elevation:6 | Sticky cart bar |
| `sheet` | y:-4 blur:16 opacity:0.12 elevation:12 | Bottom sheet / modal |

### 2.6 Touch & Layout
- Minimum touch target: `48x48` (use `minHeight: 48`).
- Screen horizontal padding: `16` (`lg`).
- Content max width: `720` (centered on tablets).
- Sticky bottom bar safe area: respect device insets + `16px` padding.

---

## 3. Component Specs

### 3.1 KPI Stat Card
**Purpose:** Show a single key metric on the dashboard at a glance.

**Anatomy:**
- Container: `surface` card, `radius.lg`, `shadow.card`, padding `lg`, min height `96`.
- Top row: icon-in-tinted-circle (24px icon, 36px circle) + optional trend/meta chip (right).
- Label: `small`/`textMuted` (e.g., "Today's Sales").
- Value: `h2`/`text` (e.g., `TZS 1,250,000`). Use `display` when card is featured/full-width.
- Subtext: `small`/`textSubtle` (e.g., "vs yesterday +8%").

**Variants:**
- `default` (neutral), `primary` (teal tint icon), `warning` (amber), `danger` (crimson).
- `adminOnly`: if user is not admin, card is not rendered (used for Profit).

**States:** default, pressed (scale 0.98 / opacity 0.92 for tappable cards).  
**Accessibility:** whole card `accessibilityRole="summary"` (or button if tappable); value announced as text.

**Props (TS):**
```ts
type KpiStatCardProps = {
  label: string;
  value: string;
  subtext?: string;
  icon: React.ReactNode;
  tone?: 'default' | 'primary' | 'warning' | 'danger';
  onPress?: () => void;
};
```

---

### 3.2 Expiry Badge Pill
**Purpose:** Instant, color-coded expiry/stock risk signal. Used in search rows and batch lists.

**Anatomy:** horizontal pill, `radius.pill`, padding `4px 10px`, icon (optional, 12px) + label `smallMedium`.

**Variants (auto-computed from `expiry_date` / `quantity`):**
| Variant | Condition | FG / BG | Label example |
|---|---|---|---|
| `expired` | expiry < today | `danger` / `dangerSoft` | `Expired` |
| `near` | 0–30 days left | `warning` / `warningSoft` | `Expires in 12d` |
| `ok` | > 30 days left | `success` / `#DCFCE7` | `Exp 2026-10` |
| `out` | quantity <= 0 | `danger` / `dangerSoft` | `Out of stock` |
| `low` | quantity <= reorder_level | `warning` / `warningSoft` | `Low: 4 left` |

**Rules:** Expiry status takes precedence over stock status when showing an expiry badge; stock badge is separate. FEFO lists sort by earliest expiry first.

**Props:**
```ts
type ExpiryBadgeProps = {
  expiryDate?: string; // ISO
  quantity?: number;
  reorderLevel?: number;
  kind?: 'expiry' | 'stock';
};
```

---

### 3.3 Medicine Search Row
**Purpose:** Fast scan-and-pick row for POS search results and inventory lists.

**Anatomy (min height 72, full-width tappable):**
- Left: medicine avatar (40px rounded square, `primarySoft`, first letter / pill icon).
- Middle (flex 1):
  - Line 1: Medicine name (`h3`, `text`, numberOfLines 1) + strength/form (`small`, muted).
  - Line 2: Batch `#` + expiry badge pill (compact).
  - Line 3 (POS mode): `TZS {selling_price}` (`bodyMedium`, `primary`) · `In stock: {qty}`.
- Right: action
  - POS mode: qty stepper / `Add` button (primary, min 48x48). Shows current cart qty when >0.
  - Inventory mode: chevron `>`.

**States:** default; pressed (bg `surfaceAlt`); disabled/out-of-stock (opacity 0.5, Add disabled, shows `out` badge).  
**Performance:** rendered in `FlatList` with `getItemLayout`/fixed height where possible.

**Props:**
```ts
type MedicineSearchRowProps = {
  medicine: MedicineWithBatch;
  mode: 'pos' | 'inventory';
  cartQty?: number;
  onAdd?: () => void;
  onDecrement?: () => void;
  onPress?: () => void;
};
```

---

### 3.4 Bottom Checkout Sheet
**Purpose:** Persistent, thumb-reachable cart summary + checkout entry. The core one-handed control.

**Anatomy:**
- **Collapsed (sticky bar, always visible on POS when cart not empty):** sits above safe area, `surface`, top radius `xl`, `shadow.float`.
  - Left: cart icon + item count pill (e.g., "3 items").
  - Middle: total `h2` `TZS 24,500`.
  - Right: primary CTA `Checkout` (min height 48, radius `md`).
- **Expanded (bottom sheet, modal over dimmed backdrop):**
  - Handle bar + "Cart" title + "Clear" text action.
  - Cart line list (scroll): name, unit/pack toggle, qty stepper, line total, swipe-to-remove.
  - Subtotal / discount (optional) / Total (`display`).
  - Payment method selector: horizontal chips (Cash, M-Pesa, Mixx by Yas, Airtel Money, Insurance) — single select, large touch targets.
  - For M-Pesa/Mixx/Airtel: optional reference input.
  - For Mix/Insurance: amount split fields.
  - Primary CTA: `Confirm Sale · TZS 24,500` (full width, 52px height).
  - Offline note: "Will sync when online" banner when offline.

**Behavior:**
- Collapsed bar tap or `Checkout` opens expanded sheet.
- Confirm runs atomic sale; on success opens Receipt Modal.
- Sheet respects keyboard (payment ref input).

**Props:**
```ts
type CheckoutSheetProps = {
  items: CartItem[];
  total: number;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  onConfirm: (payment: PaymentPayload) => Promise<void>;
  isOffline: boolean;
};
```

---

### 3.5 Thermal/WhatsApp Receipt Modal
**Purpose:** Confirm sale success and provide a shareable receipt (WhatsApp/PDF text) that mimics a thermal receipt.

**Anatomy:**
- Modal card centered (or bottom sheet on small phones), `surface`, `radius.xl`.
- Header: success check (green) + "Sale Complete" + receipt no. + timestamp.
- **Thermal receipt preview** (monospace-styled block, `surfaceAlt` background, dashed divider):
  ```
  KAJIPharm
  Dar es Salaam, Tanzania
  ------------------------
  Receipt: RCP-20260519-0012
  Date: 19/05/2026 14:32
  Cashier: Asha
  ------------------------
  Amoxicillin 500mg x2  6,000
  Paracetamol 1pk x1    3,500
  ------------------------
  TOTAL           TZS 9,500
  Paid (M-Pesa)   TZS 9,500
  Ref: QK12345
  ------------------------
  Thank you - Get well soon!
  ```
- Actions (stacked / row):
  - Primary: `Share on WhatsApp` (WhatsApp green accent or primary) — opens WhatsApp with prefilled text.
  - Secondary: `Copy / Share PDF text` (uses system share sheet with plain text).
  - Tertiary: `Done` (closes, resets cart).

**Props:**
```ts
type ReceiptModalProps = {
  visible: boolean;
  sale: SaleReceipt;
  onClose: () => void;
};
```

**Share format:** plain text thermal layout (same as preview) so it pastes cleanly into WhatsApp.

---

## 4. Layout Wireframes

### 4.1 Dashboard (one-handed glance)
```
┌──────────────────────────────┐
│ KAJIPharm        [Sync●] [A] │  header: brand + sync status + avatar
│ Good afternoon, Asha         │
├──────────────────────────────┤
│ ┌──────────┐ ┌──────────┐    │
│ │ Today's  │ │ Receipts │    │  KPI row 1 (2-up cards)
│ │ Sales    │ │   24     │    │
│ │TZS 1.25M │ │ today    │    │
│ └──────────┘ └──────────┘    │
│ ┌──────────┐ ┌──────────┐    │
│ │ Profit   │ │ Low Stock│    │  KPI row 2 (Profit = Admin only)
│ │TZS 310K  │ │  5 items │    │  Low stock = warning tone
│ │ (Admin)  │ │ [View]   │    │
│ └──────────┘ └──────────┘    │
│                              │
│ Expiry Alerts (FEFO)   See all│  section header
│ ┌──────────────────────────┐ │
│ │! Amoxicillin 500mg       │ │  alert row: name + batch + pill
│ │  Batch B-102  [Exp 6d]  >│ │  (amber/red pill)
│ ├──────────────────────────┤ │
│ │! Cough Syrup 100ml       │ │
│ │  Batch C-044  [Expired] >│ │
│ └──────────────────────────┘ │
│                              │
│ Quick Actions                │
│ [ + New Sale ] [ + Stock ]   │  big thumb-reach buttons
│                              │
├──────────────────────────────┤
│  Home   POS   Stock  Reports │  bottom tab bar (thumb zone)
└──────────────────────────────┘
```
**Notes:** Profit card hidden for Cashier (grid reflows to 3 cards). Alerts sorted FEFO. Quick actions sit above tab bar for thumb reach.

### 4.2 POS / Sales Screen (speed-optimized)
```
┌──────────────────────────────┐
│ < POS            [Scan] [⋯]  │  scan = barcode camera
├──────────────────────────────┤
│ 🔍 Search medicine / barcode │  LARGE search, autofocus option
├──────────────────────────────┤
│ RESULTS                      │
│ ┌──────────────────────────┐ │
│ │[Rx] Paracetamol 500mg    │ │
│ │     Panadol · B#A12      │ │
│ │     [Exp Oct 2026]       │ │
│ │     TZS 500   Stock:120  │ │
│ │                 [-] 2 [+]│ │  inline stepper (thumb)
│ ├──────────────────────────┤ │
│ │[Rx] Amoxicillin 500mg    │ │
│ │     Caps · B#B102        │ │
│ │     [Expires in 6d]      │ │  amber pill
│ │     TZS 3,000  Stock:18  │ │
│ │                    [Add] │ │
│ ├──────────────────────────┤ │
│ │[Rx] ORS Sachet           │ │
│ │     ...  [Out of stock]  │ │  disabled
│ └──────────────────────────┘ │
│                              │
│        (list scrolls)        │
│                              │
├══════════════════════════════┤  STICKY BOTTOM CART BAR
│ 🛒 3 items   TZS 24,500     │  (always visible when cart>0)
│              [ Checkout ]    │
└──────────────────────────────┘
  Tab bar hidden during active sale to maximize space
```

**Expanded Checkout Sheet (over POS):**
```
┌──────────────────────────────┐
│░░░░░░░ dimmed backdrop ░░░░░░│
│┌────────────────────────────┐│
│  ──  Cart            Clear  ││
│  Paracetamol 500mg          ││
│  [Unit|Pack]  [-] 2 [+] 1,000│
│  Amoxicillin 500mg          ││
│  [Unit|Pack]  [-] 1 [+] 3,000│
│  ─────────────────────────  ││
│  Total          TZS 4,000   ││
│                              ││
│  Payment                     ││
│  (Cash)(M-Pesa)(Mixx)(Airtel)││  horizontal chips
│  (Insurance)                 ││
│  [ M-Pesa Ref (optional)   ] ││
│                              ││
│  [ Confirm Sale · TZS 4,000 ]││  52px primary CTA
│  ⓘ Offline: will sync later  ││  (only when offline)
└──────────────────────────────┘
```

### 4.3 Batch Inventory (FEFO, zero clutter)
```
┌──────────────────────────────┐
│ Inventory          [+ Batch] │  add batch = admin/cashier per policy
├──────────────────────────────┤
│ 🔍 Search medicine...        │
│ [All] [Low stock] [Near exp] │  filter chips
│ [Expired]                    │
├──────────────────────────────┤
│ Amoxicillin 500mg  (Caps)    │  medicine group header
│  Reorder level: 20 · 3 batches│
│ ┌──────────────────────────┐ │
│ │ B#B102  Exp 2026-05-25   │ │  FEFO order (earliest first)
│ │ [Expires in 6d]  Qty: 18 │ │
│ │ Buy 2000 / Sell 3000 TZS │ │  Admin sees buy price; cashier hides
│ ├──────────────────────────┤ │
│ │ B#B119  Exp 2026-11-01   │ │
│ │ [Exp Nov 2026]   Qty: 60 │ │
│ │ Buy 2000 / Sell 3000 TZS │ │
│ └──────────────────────────┘ │
│                              │
│ Paracetamol 500mg (Tabs)     │
│ ┌──────────────────────────┐ │
│ │ B#A12   Exp 2026-10-10   │ │
│ │ [OK]             Qty: 120│ │
│ │ Buy 200 / Sell 500 TZS   │ │
│ └──────────────────────────┘ │
│        (scroll)              │
├──────────────────────────────┤
│  Home   POS   Stock  Reports │
└──────────────────────────────┘
```
**Notes:** Batches are grouped under medicine and sorted by `expiry_date ASC` (FEFO). Buy price hidden for Cashier role. "Add Batch" opens a bottom sheet form (medicine, batch no, expiry, qty, buy/sell, reorder). Destructive delete is Admin-only.

---

## 5. Navigation & Information Architecture
- **Bottom tabs (4):** Home (Dashboard), POS, Stock (Inventory), Reports.
- **Auth stack:** Login -> App tabs.
- **POS flow:** Search -> add to cart -> checkout sheet -> confirm -> receipt modal -> reset.
- **Role gating:** `profit` KPI, `buying_price`, delete actions visible only to `admin`.

## 6. Offline & Sync UX
- Persistent small status chip in header: `Online` (green dot) / `Offline` (amber dot) / `Syncing...`.
- Sales made offline are stored in local SQLite queue with `sync_status=pending`.
- On reconnect, queue syncs FIFO; conflicts (insufficient stock) surface as a "Needs review" alert.
- User never blocked from completing a sale due to connectivity (stock check uses local cache when offline, with server reconciliation on sync).
