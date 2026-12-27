// Every page of the POS: its address, sidebar entry and who may open it.
import type { User } from '@/lib/api';
import Dashboard from './Dashboard';
import Sell from './Sell';
import Sales from './Sales';
import Invoices from './Invoices';
import { Customers, Credit } from './Customers';
import Medicines from './Medicines';
import Stock from './Stock';
import Purchases from './Purchases';
import { Expenses, Approvals, Budgets, Advances, Recurring, Payees } from './Spending';
import { Accounting, Reports } from './Finance';
import { Staff, SettingsPage, HowToUse } from './Business';
import { t } from '@/lib/i18n';

type Role = User['role'];
const ALL: Role[] = ['admin', 'pharmacist', 'cashier'];
const STAFF: Role[] = ['admin', 'pharmacist'];
const ADMIN: Role[] = ['admin'];

export const PAGES: { path: string; label: string; section?: string; roles: Role[]; Component: () => React.ReactNode; icon: React.ReactNode }[] = [
  { path: '/', label: t("Dashboard"), roles: ALL, Component: Dashboard, icon: <path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z" /> },
  { path: '/sell', label: t("Sell"), section: t("Sales"), roles: ALL, Component: Sell, icon: <><rect x="4" y="3" width="16" height="12" rx="2" /><path d="M8 7h8M8 11h5M6 19h12M9 15v4M15 15v4" /></> },
  { path: '/sales', label: t("Sales history"), section: t("Sales"), roles: ALL, Component: Sales, icon: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></> },
  { path: '/invoices', label: t("Invoices"), section: t("Sales"), roles: STAFF, Component: Invoices, icon: <><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4M10 12h5M10 16h5" /></> },
  { path: '/customers', label: t("Customers"), section: t("Sales"), roles: ALL, Component: Customers, icon: <><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0" /><circle cx="17" cy="9" r="2.4" /><path d="M16 13.6a4.5 4.5 0 0 1 5 4.4" /></> },
  { path: '/credit', label: t("Credit"), section: t("Sales"), roles: ALL, Component: Credit, icon: <><rect x="3" y="6" width="18" height="12" rx="2.5" /><circle cx="12" cy="12" r="2.5" /><path d="M6.5 9.5v5M17.5 9.5v5" /></> },
  { path: '/medicines', label: t("Medicines"), section: t("Stock"), roles: ALL, Component: Medicines, icon: <><path d="M20 12l-8 8-8-8V4h8z" /><circle cx="8.5" cy="8.5" r="1.3" /></> },
  { path: '/stock', label: t("Stock"), section: t("Stock"), roles: ALL, Component: Stock, icon: <><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" /><path d="M4 7.5l8 4.5 8-4.5M12 12v9" /></> },
  { path: '/purchases', label: t("Purchases"), section: t("Stock"), roles: STAFF, Component: Purchases, icon: <><path d="M3 4h2.5l2.2 10.3a1.5 1.5 0 0 0 1.5 1.2h7.7a1.5 1.5 0 0 0 1.5-1.2L20 8H6.4" /><circle cx="9.5" cy="19.5" r="1.3" /><circle cx="17" cy="19.5" r="1.3" /></> },
  { path: '/expenses', label: t("Expenses"), section: t("Spending"), roles: ALL, Component: Expenses, icon: <><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v4" /><rect x="4" y="7" width="16" height="12" rx="2.5" /><path d="M16 13h.01" /></> },
  { path: '/approvals', label: t("Approvals"), section: t("Spending"), roles: ADMIN, Component: Approvals, icon: <><path d="M9 12l2 2 4-4" /><circle cx="12" cy="12" r="9" /></> },
  { path: '/budgets', label: t("Budgets"), section: t("Spending"), roles: ADMIN, Component: Budgets, icon: <><circle cx="12" cy="12" r="9" /><path d="M12 3v9l6 4" /></> },
  { path: '/advances', label: t("Advances"), section: t("Spending"), roles: ALL, Component: Advances, icon: <><rect x="3" y="6" width="18" height="12" rx="2.5" /><path d="M7 12h10" /></> },
  { path: '/recurring', label: t("Recurring bills"), section: t("Spending"), roles: ADMIN, Component: Recurring, icon: <><path d="M20 12a8 8 0 1 1-2.3-5.7" /><path d="M20 4v4h-4" /></> },
  { path: '/payees', label: t("Payees"), section: t("Spending"), roles: STAFF, Component: Payees, icon: <><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0" /><path d="M16 11h5M18.5 8.5v5" /></> },
  { path: '/accounting', label: t("Accounting"), section: t("Finance"), roles: ADMIN, Component: Accounting, icon: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M8 7h8M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01" /></> },
  { path: '/reports', label: t("Reports"), section: t("Finance"), roles: ADMIN, Component: Reports, icon: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /> },
  { path: '/staff', label: t("Staff"), section: t("Business"), roles: ADMIN, Component: Staff, icon: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></> },
  { path: '/how-to-use', label: t("How to use"), section: t("Business"), roles: ALL, Component: HowToUse, icon: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="m10 8 6 4-6 4z" /></> },
  { path: '/settings', label: t("Settings"), section: t("Business"), roles: ALL, Component: SettingsPage, icon: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" /></> },
];
