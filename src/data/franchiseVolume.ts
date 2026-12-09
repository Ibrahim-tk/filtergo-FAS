import type { Bill, Company, Invoice } from '../types/fas';
import { centralNow } from '../utils/period';
import { billInvoiceIds } from '../utils/bills';
import { computePayable, invoiceGross } from '../utils/payable';

/**
 * Demo data: the anonymized report gives the franchise portal's account (FG0001) about 55 invoices a month. A real
 * franchise of its size sends 100–350, so its months are filled out with invoices like its own: the same filter
 * lines and prices, more customers, weekdays busier than weekends. Deterministic, so reloads show the same data.
 */

const BUSY_FRANCHISE = 'fr-01';
/** Seed dates (before the store shifts them to end today): from here to the report's last day. */
const FIRST_DAY = '2026-06-12';

/** More customers for the franchise, in its own market (made-up names). */
const EXTRA_CUSTOMERS = [
  'Trinity Medical Plaza',
  'Oak Lawn Dental Group',
  'Grapevine Family Clinic',
  'Arlington Business Center',
  'Irving Corporate Suites',
  'Plano Veterinary Hospital',
  'Denton Senior Residences',
  'Frisco Fitness Studio',
  'Mesquite Auto Care',
  'Garland Public Library',
  'Richardson Tech Park',
  'Lewisville Community Church',
  'Carrollton Self Storage',
  'Grand Prairie Elementary',
  'McKinney Urgent Care',
  'Allen Office Park',
  'Bedford Pediatrics',
  'Euless Credit Union',
  'Coppell Dance Academy',
  'Southlake Dermatology',
  'Keller Animal Clinic',
  'Rowlett Bakery & Cafe',
];

export const extraCompanies: Company[] = EXTRA_CUSTOMERS.map((name, i) => ({ id: `co-01-g${i + 1}`, franchiseId: BUSY_FRANCHISE, name }));

function hashOf(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function addDays(iso: string, days: number) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** This month for the busy franchise: about this many invoices, and this many of them billed (one bill each). */
const MONTH_INVOICES = 127;
const MONTH_BILLED = 99;
/**
 * The first day of the current month in seed dates (the seed's last day becomes today once the store shifts it), so
 * "this month" in the app is the busy one.
 */
function monthStart(lastDay: string) {
  return addDays(lastDay, -(centralNow().getDate() - 1));
}

/** New invoices for the busy franchise up to `lastDay` (the seed's last day), built from its own invoices' lines and terms. */
export function busyFranchiseInvoices(invoices: Invoice[], companies: Company[], lastDay: string): Invoice[] {
  const own = invoices.filter((i) => i.franchiseId === BUSY_FRANCHISE);
  if (!own.length) return [];
  const lines = own.flatMap((i) => i.lineItems);
  const customers = [...companies.filter((c) => c.franchiseId === BUSY_FRANCHISE), ...extraCompanies].map((c) => c.id);
  const template = own[0];
  const usedNumbers = new Set(invoices.map((i) => i.number));
  const out: Invoice[] = [];
  let seq = 0;
  // This month: spread enough invoices over its days (weekdays three times as busy as weekends) to reach MONTH_INVOICES.
  const start = monthStart(lastDay);
  const monthDays: string[] = [];
  for (let day = start; day <= lastDay; day = addDays(day, 1)) monthDays.push(day);
  const weekend = (day: string) => [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay());
  const toAdd = Math.max(0, MONTH_INVOICES - own.filter((i) => i.invoiceDate >= start).length);
  const weights = monthDays.map((d) => (weekend(d) ? 1 : 3));
  const totalWeight = weights.reduce((t, w) => t + w, 0) || 1;
  const monthCount = new Map<string, number>();
  let given = 0;
  monthDays.forEach((d, i) => {
    const n = i === monthDays.length - 1 ? toAdd - given : Math.round((toAdd * weights[i]) / totalWeight);
    monthCount.set(d, Math.max(0, n));
    given += Math.max(0, n);
  });
  for (let day = FIRST_DAY; day <= lastDay; day = addDays(day, 1)) {
    const dow = new Date(`${day}T00:00:00Z`).getUTCDay();
    const h = hashOf(day);
    // Some months run busier than others (0.6x–1.4x); weekdays 4–13 invoices, weekends 0–2.
    const factor = 0.6 + (hashOf(day.slice(0, 7)) % 5) * 0.2;
    const count = monthCount.get(day) ?? (dow === 0 || dow === 6 ? h % 3 : Math.round((4 + (h % 10)) * factor));

    for (let k = 0; k < count; k += 1) {
      seq += 1;
      const r = hashOf(`${day}-${k}`);
      let n = 100000 + (r % 900000);
      while (usedNumbers.has(`dm_${n}`)) n = n === 999999 ? 100000 : n + 1;
      usedNumbers.add(`dm_${n}`);
      const lineCount = 1 + (r % 7 === 0 ? 2 : r % 4 === 0 ? 1 : 0);
      out.push({
        ...template,
        id: `inv-g${seq}`,
        number: `dm_${n}`,
        companyId: customers[(r >>> 3) % customers.length],
        invoiceDate: day,
        dueDate: addDays(day, 15),
        paidStatus: 'paid',
        status: 'unprocessed',
        lineItems: Array.from({ length: lineCount }, (_, j) => {
          const li = lines[(r + j * 7919) % lines.length];
          return { ...li, id: `li-g${seq}-${j + 1}` };
        }),
      });
    }
  }
  return out;
}

/**
 * Demo data: invoices follow the normal flow. Customers pay most invoices within a couple of weeks, so only some of
 * the last 14 days' invoices are still unpaid. Paid invoices go on a bill at the next run, a few days after the invoice
 * (the newest week is still waiting for its run). Each invoice is on exactly one bill; unpaid invoices are never billed.
 */
/** `lastDay` is the seed's last day (it becomes today once the store shifts the dates). */
export function paidAndBilled(invoices: Invoice[], bills: Bill[], lastDay: string): { invoices: Invoice[]; bills: Bill[] } {
  const billed = new Set(bills.flatMap(billInvoiceIds));
  const newBills: Bill[] = [];
  // The busy franchise this month: billing runs daily, so its invoices are billed a day or so after they're paid; only
  // the newest ones (about MONTH_INVOICES - MONTH_BILLED) are still waiting — some unpaid, some paid and unbilled.
  const start = monthStart(lastDay);
  const monthInvoices = invoices
    .filter((i) => i.franchiseId === BUSY_FRANCHISE && i.invoiceDate >= start)
    .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate) || b.id.localeCompare(a.id));
  const waiting = new Set(monthInvoices.slice(0, Math.max(0, monthInvoices.length - MONTH_BILLED)).map((i) => i.id));
  const inMonth = new Set(monthInvoices.map((i) => i.id));
  const next = invoices.map((inv): Invoice => {
    if (billed.has(inv.id) || inv.status === 'processed') return inv;
    const h = hashOf(inv.id);
    if (inMonth.has(inv.id)) {
      // Waiting: about 6 in 10 not paid yet; the rest paid and waiting for the next run.
      if (waiting.has(inv.id)) return { ...inv, paidStatus: h % 5 < 3 ? 'unpaid' : 'paid' };
      const split = computePayable(invoiceGross(inv), inv.royaltyPct, inv.feePct, inv.serviceFeePct ?? 0);
      newBills.push({
        id: `BILL-G${newBills.length + 1}`,
        invoiceId: inv.id,
        franchiseId: inv.franchiseId,
        companyId: inv.companyId,
        gross: split.gross,
        royalty: split.royalty,
        fees: split.fees,
        ...(split.service > 0 && { service: split.service }),
        amount: split.payable,
        status: 'synced',
        invoiceDate: inv.invoiceDate,
        billDate: [addDays(inv.invoiceDate, h % 2), lastDay].sort()[0],
      });
      return { ...inv, paidStatus: 'paid', status: 'processed' };
    }
    if (inv.invoiceDate > addDays(lastDay, -14) && h % 5 < 3) return { ...inv, paidStatus: 'unpaid' };
    if (inv.invoiceDate > addDays(lastDay, -7)) return { ...inv, paidStatus: 'paid' };
    const split = computePayable(invoiceGross(inv), inv.royaltyPct, inv.feePct, inv.serviceFeePct ?? 0);
    // Before this month the busy franchise's runs were weekly; its last run of the month falls before this month starts.
    const runDate = [addDays(inv.invoiceDate, 3 + (h % 4)), lastDay].sort()[0];
    const billDate = inv.franchiseId === BUSY_FRANCHISE && inv.invoiceDate < start && runDate >= start ? addDays(start, -1) : runDate;
    newBills.push({
      id: `BILL-G${newBills.length + 1}`,
      invoiceId: inv.id,
      franchiseId: inv.franchiseId,
      companyId: inv.companyId,
      gross: split.gross,
      royalty: split.royalty,
      fees: split.fees,
      ...(split.service > 0 && { service: split.service }),
      amount: split.payable,
      status: 'synced',
      invoiceDate: inv.invoiceDate,
      billDate,
    });
    return { ...inv, paidStatus: 'paid', status: 'processed' };
  });
  return { invoices: next, bills: [...bills, ...newBills] };
}
