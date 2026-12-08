import type { Bill, Franchise, Invoice, QboBillLine, Vendor } from '../types/fas';
import { billInvoiceIds } from './bills';
import { invoiceGross, round2 } from './payable';
import { isOtherFranchise } from './other';

/**
 * A bill in QuickBooks' bill import shape (layout E): vendor code + count numbers (FG-00012-008), the franchise as the vendor,
 * Net terms with a due date, a memo listing the invoices, and per-invoice account lines.
 */

/** Default payment terms when a franchise has none of its own. */
export const DEFAULT_TERMS_DAYS = 10;
/** Bill due date when a franchise sets none: 10 days after the bill date. */
export const DEFAULT_BILL_DUE_DAYS = 10;

/** "FG0012" → "00012": the franchise's number, padded to five digits. */
export function franchiseDigits(f: Pick<Franchise, 'id' | 'name'>): string {
  const digits = /(\d+)\s*$/.exec(f.name)?.[1] ?? /(\d+)\s*$/.exec(f.id)?.[1] ?? '0';
  return digits.slice(-5).padStart(5, '0');
}

/** Vendor code in QuickBooks: FG-00012. */
export function vendorCode(f: Pick<Franchise, 'id' | 'name'>): string {
  // "Other" bills have no franchise vendor code; they number as OTHER-001.
  return isOtherFranchise(f.id) ? 'OTHER' : `FG-${franchiseDigits(f)}`;
}

/** The franchise's own vendor record (FG-00012 + its legal name). */
export function ownVendor(f: Franchise): Vendor {
  return { code: vendorCode(f), name: f.vendorName };
}

/** The vendor its bills are made out to: the one chosen in its configuration, else its own. */
export function franchiseVendor(f: Franchise): Vendor {
  return f.vendor ?? ownVendor(f);
}

/** "FG-00012 Unless He Builds LLC" (just the code when no legal name is on file). */
export function vendorLabel(v: Vendor): string {
  return v.name ? `${v.code} ${v.name}` : v.code;
}

/** Every franchise's own vendor record, once each: the vendors a franchise's bills can be made out to. */
export function vendorOptions(franchises: Franchise[]): Vendor[] {
  const seen = new Set<string>();
  return franchises.map(ownVendor).filter((v) => !seen.has(v.code) && !!seen.add(v.code));
}

/** Vendor as QuickBooks lists it: "FG-00012 Unless He Builds LLC", the chosen vendor when it isn't the franchise's own. */
export function vendorName(f: Franchise): string {
  return vendorLabel(franchiseVendor(f));
}

/** The bill's vendor: the one typed in Create bill ("Other" bills), else the franchise. */
export function billVendor(b: Partial<Pick<Bill, 'qbo'>>, f: Franchise): string {
  return b.qbo?.vendor?.trim() || vendorName(f);
}

/**
 * The vendor code a franchise's bill numbers start with: the vendor its bills are made out to (FG-00012), so two
 * franchises sharing one owner's vendor share one count. "Other" bills number as OTHER-001.
 */
export function billVendorCode(franchiseId: string, franchises: Franchise[]): string {
  if (isOtherFranchise(franchiseId)) return 'OTHER';
  const f = franchises.find((x) => x.id === franchiseId);
  return f ? franchiseVendor(f).code : vendorCode({ id: franchiseId, name: franchiseId });
}

/** The next bill number for a vendor: its code, then one more than the highest count it has used (FG-00012-008). */
export function nextBillNumber(bills: Pick<Bill, 'number'>[], code: string): string {
  const prefix = `${code}-`;
  const max = bills.reduce((m, b) => (b.number?.startsWith(prefix) ? Math.max(m, Number(b.number.slice(prefix.length)) || 0) : m), 0);
  return `${prefix}${String(max + 1).padStart(3, '0')}`;
}

/** Numbers new bills in the order given, after the numbers the existing bills already use; `codeOf` gives each bill's vendor code. */
export function numberBills<T extends Partial<Pick<Bill, 'number'>>>(newBills: T[], existing: Pick<Bill, 'number'>[], codeOf: (b: T) => string): T[] {
  const used: Pick<Bill, 'number'>[] = [...existing];
  return newBills.map((b) => {
    const numbered = { ...b, number: b.number ?? nextBillNumber(used, codeOf(b)) };
    used.push(numbered);
    return numbered;
  });
}

/** QuickBooks bill number (Vendor_Count, FG-00012-008); a bill without one yet shows a dash. */
export function qboBillNumber(b: Partial<Pick<Bill, 'number'>>): string {
  return b.number ?? '—';
}

/** The franchise's terms in days: its Bill due date (which replaced the separate payment terms). */
export function termsDays(f?: Partial<Pick<Franchise, 'termsDays' | 'billDueDays'>>): number {
  return f?.billDueDays ?? f?.termsDays ?? DEFAULT_TERMS_DAYS;
}

/** "Net 10". */
export function termsLabel(f?: Pick<Franchise, 'termsDays'>): string {
  return `Net ${termsDays(f)}`;
}

/** ISO date plus a number of days. */
export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Days after the bill date that a franchise's bills fall due (franchise configuration → Bill due date). */
export function billDueDays(f?: Pick<Franchise, 'billDueDays'>): number {
  return f?.billDueDays ?? DEFAULT_BILL_DUE_DAYS;
}

/** "Net 10": the Bill due date options, worded as QuickBooks payment terms ("Due on receipt" for 0 days). */
export const billDueLabelFor = (days: number) => (days === 0 ? 'Due on receipt' : `Net ${days}`);

/** The due date set in Create bill, else the bill date plus the franchise's bill due date. */
export function billDueDate(b: Pick<Bill, 'billDate'> & Partial<Pick<Bill, 'qbo'>>, f?: Pick<Franchise, 'billDueDays'>): string {
  return b.qbo?.dueDate ?? addDaysIso(b.billDate, billDueDays(f));
}

/** "Net 10": the bill's own terms when set in Create bill, else the franchise's. */
export function billTermsLabel(b: Partial<Pick<Bill, 'qbo'>>, f?: Pick<Franchise, 'termsDays'>): string {
  return b.qbo ? termsLabelFor(b.qbo.termsDays) : termsLabel(f);
}

/** Terms offered in Create bill. */
export const TERMS_OPTIONS = [0, 10, 15, 30, 45, 60];
export const termsLabelFor = (days: number) => (days === 0 ? 'Due on receipt' : `Net ${days}`);
/** The same terms in plain words for the screen ("10 days"); QuickBooks still gets "Net 10". */
export const payWithinLabel = (days: number) => (days === 0 ? 'Right away' : `${days} days`);
/** Plain-words terms for a bill: its own, else the franchise's. */
export function billPayWithin(b: Partial<Pick<Bill, 'qbo'>>, f?: Pick<Franchise, 'termsDays'>): string {
  return payWithinLabel(b.qbo ? b.qbo.termsDays : termsDays(f));
}

/** "INV_231640" / "I231640" → "231640". */
export function invoiceDigits(number: string): string {
  return number.replace(/^[A-Za-z]+_?/, '');
}

/** "Invoices 229895, 229864", or "Invoice 231640" for a single invoice. */
export function billMemo(b: Pick<Bill, 'invoiceId' | 'invoiceIds'> & Partial<Pick<Bill, 'qbo'>>, invoiceNumber: (id: string) => string): string {
  return b.qbo?.memo ?? memoFor(billInvoiceIds(b).map(invoiceNumber));
}

/** Memo for a set of invoice numbers: "Invoice 231640" for one, "Invoices 229895, 229864, 230191" for several. */
export function memoFor(invoiceNumbers: string[]): string {
  if (!invoiceNumbers.length) return '';
  const digits = invoiceNumbers.map(invoiceDigits);
  return digits.length === 1 ? `Invoice ${digits[0]}` : `Invoices ${digits.join(', ')}`;
}

export type QboAccount = { code: string; name: string; short: string };

export const ACCOUNTS = {
  clearing: { code: '28000', name: 'Franchisees Sales Clearing', short: 'Sales clearing' },
  royalties: { code: '450200', name: 'Franchise Revenue:Royalties & Fees', short: 'Royalties & fees' },
} satisfies Record<string, QboAccount>;

/**
 * Chart of accounts: each parent account holds one sub-account per franchise, which QuickBooks names
 * "Parent:Sub". Placeholder sub-account names until the full list per franchise is supplied.
 */
export type CoaKey = 'clearing' | 'royalties' | 'note' | 'receivable';
export const COA_PARENTS: (QboAccount & { key: CoaKey; sub: (digits: string) => string })[] = [
  { key: 'clearing', ...ACCOUNTS.clearing, sub: (d) => `Sales Clearing - ${d}` },
  { key: 'royalties', ...ACCOUNTS.royalties, sub: (d) => `Royalty Fee - ${d}` },
  { key: 'note', code: '170012', name: 'Territory Note Receivable - LT', short: 'Territory note', sub: (d) => `Note - ${d}` },
  { key: 'receivable', code: '1-700000', name: 'Territory Receivable', short: 'Territory receivable', sub: (d) => `Territory Receivable - ST - ${d}` },
];

/** A franchise's sub-account under a parent ("Other" and Global post to the parent itself). */
export function franchiseAccount(key: CoaKey, f?: Pick<Franchise, 'id' | 'name'>): QboAccount {
  const p = COA_PARENTS.find((x) => x.key === key)!;
  const parent = { code: p.code, name: p.name, short: p.short };
  return f && !isOtherFranchise(f.id) ? { ...parent, name: `${p.name}:${p.sub(franchiseDigits(f))}` } : parent;
}

/** The parent account's name for a code ("28000" → "Franchisees Sales Clearing"), without the franchise's sub-account. */
export function parentAccountName(code: string, name: string): string {
  return COA_PARENTS.find((p) => p.code === code)?.name ?? name;
}

/** A franchise's sub-accounts, each with its parent. */
export function franchiseChart(f: Pick<Franchise, 'id' | 'name'>): { parent: QboAccount; account: QboAccount; sub: string }[] {
  return COA_PARENTS.map((p) => ({ parent: { code: p.code, name: p.name, short: p.short }, account: franchiseAccount(p.key, f), sub: p.sub(franchiseDigits(f)) }));
}

export function territoryNoteAccount(f: Pick<Franchise, 'id' | 'name'>): QboAccount {
  return franchiseAccount('note', f);
}

/**
 * The rest of the chart of accounts offered in the Category/Account pickers. Sample accounts in QuickBooks'
 * style (added on request so the picker has a realistic list); the three bill accounts above come first.
 */
const MORE_ACCOUNTS: QboAccount[] = [
  { code: '28100', name: 'Franchisee Payables', short: 'Franchisee payables' },
  { code: '28200', name: 'Franchisee Deposits Clearing', short: 'Deposits clearing' },
  { code: '450100', name: 'Franchise Revenue:Initial Franchise Fees', short: 'Initial franchise fees' },
  { code: '450300', name: 'Franchise Revenue:Marketing Fund', short: 'Marketing fund' },
  { code: '450400', name: 'Franchise Revenue:Technology Fees', short: 'Technology fees' },
  { code: '450500', name: 'Franchise Revenue:Service Fees', short: 'Service fees' },
  { code: '170000', name: 'Notes Receivable - Franchisees', short: 'Notes receivable' },
  { code: '120000', name: 'Accounts Receivable', short: 'Accounts receivable' },
  { code: '200000', name: 'Accounts Payable', short: 'Accounts payable' },
  { code: '210500', name: 'Sales Tax Payable', short: 'Sales tax payable' },
  { code: '100100', name: 'Operating Checking', short: 'Operating checking' },
  { code: '610400', name: 'Bank Service Charges', short: 'Bank charges' },
];

/** The accounts a franchise bill can post to: the three bill accounts first, then the rest of the chart. */
/** Account picker options; without a franchise (Global) the territory note account is the generic one. */
export function accountOptions(f?: Pick<Franchise, 'id' | 'name'>): QboAccount[] {
  return [...COA_PARENTS.map((p) => franchiseAccount(p.key, f)), ...MORE_ACCOUNTS];
}

export function accountByCode(code: string, f: Pick<Franchise, 'id' | 'name'>): QboAccount {
  return accountOptions(f).find((a) => a.code === code) ?? { code, name: code, short: code };
}

/** A line's description without the invoice number in front ("231640 Royalty/Service Fee" → "Royalty/Service Fee"). */
export const plainDescription = (d: string) => d.replace(/^(Invoice\s+)?\d+\s+/i, '');

/** Plain-language label for a stored line, from its account and sign. */
function kindOf(l: Pick<QboBillLine, 'account' | 'amount' | 'description'> & { itemId?: string }): BillLineKind {
  // A bill-wide item is a fee kept by Home Office: its line counts with the fees, its offset with the income.
  if (l.itemId) return l.amount >= 0 ? 'retained' : 'royaltyIncome';
  if (l.account === '170012') return 'territoryNote';
  if (l.account === '450200') return 'royaltyIncome';
  return /payment|payout/i.test(l.description) ? 'payment' : 'retained';
}
const KIND_LABEL: Record<BillLineKind, string> = {
  payment: 'Payout',
  retained: 'Fees collected',
  royaltyIncome: 'Royalty income',
  territoryNote: 'Territory note',
};

/** "Other" bills pay a typed vendor, not a franchise. */
const kindLabel = (kind: BillLineKind, f: Pick<Franchise, 'id'>) => (kind === 'payment' && isOtherFranchise(f.id) ? 'Payment' : KIND_LABEL[kind]);

/** Plain-language label for a stored line ("Payout", "Fees collected", …). */
export const lineLabel = (l: Pick<QboBillLine, 'account' | 'amount' | 'description'>, f: Pick<Franchise, 'id'>) => kindLabel(kindOf(l), f);

export type BillLineKind = 'payment' | 'retained' | 'royaltyIncome' | 'territoryNote';

export type BillLine = {
  kind: BillLineKind;
  /** Edit bill: the bill-wide item this line belongs to. */
  itemId?: string;
  /** Plain-language description (the QuickBooks one is "231640 Royalty/Service Fee"). */
  label: string;
  /** QuickBooks description, for the import file. */
  qboDescription: string;
  account: QboAccount;
  amount: number;
};

export type BillLineGroup = {
  invoice: Invoice;
  /** This invoice's slice of the bill's gross. */
  gross: number;
  lines: BillLine[];
};

export type BillLines = {
  groups: BillLineGroup[];
  totals: { gross: number; retained: number; royaltyIncome: number; territoryNote: number; payable: number };
};

/**
 * The bill's account lines, per invoice:
 *   28000  Payout                      +payable
 *   28000  Fees collected              +royalty + fees + service
 *   450200 Royalty income             −(royalty + service)
 *   170012 Territory note             −territory fee (only when there is one)
 * so each invoice's lines add up to its payout, and the bill's to the bill total.
 * A combined bill's amounts are shared out by invoice gross; rounding lands on the last invoice.
 */
export function billLines(b: Bill, invoices: Invoice[], f: Pick<Franchise, 'id' | 'name'>): BillLines {
  if (b.qbo?.lines.length && invoices.length) return storedLines(b.qbo.lines, invoices, f);
  const grossOf = invoices.map(invoiceGross);
  const grossSum = grossOf.reduce((s, g) => s + g, 0);
  const service = b.service ?? 0;
  const parts = { gross: b.gross, royalty: b.royalty, fees: b.fees, service, payable: b.amount };
  const used = { gross: 0, royalty: 0, fees: 0, service: 0, payable: 0 };
  const note = territoryNoteAccount(f);
  const clearing = franchiseAccount('clearing', f);
  const royalties = franchiseAccount('royalties', f);

  const groups = invoices.map((invoice, i) => {
    const last = i === invoices.length - 1;
    const share = invoices.length > 1 && grossSum > 0 ? grossOf[i] / grossSum : 1;
    const slice = (k: keyof typeof parts) => {
      const v = last ? round2(parts[k] - used[k]) : round2(parts[k] * share);
      used[k] = round2(used[k] + v);
      return v;
    };
    const gross = slice('gross');
    const royalty = slice('royalty');
    const fees = slice('fees');
    const svc = slice('service');
    const payable = slice('payable');
    const lines: BillLine[] = [
      { kind: 'payment', label: kindLabel('payment', f), qboDescription: 'Payment', account: clearing, amount: payable },
      { kind: 'retained', label: 'Fees collected', qboDescription: 'Royalty/Service Fee', account: clearing, amount: round2(royalty + fees + svc) },
      { kind: 'royaltyIncome', label: 'Royalty income', qboDescription: 'Royalty/Service Fee', account: royalties, amount: -round2(royalty + svc) },
    ];
    if (fees > 0) lines.push({ kind: 'territoryNote', label: 'Territory note', qboDescription: 'Territory Sales', account: note, amount: -fees });
    // A 0% invoice (e.g. "Other" before rates are set) has no royalty lines, only its payment.
    for (let k = lines.length - 1; k > 0; k--) if (lines[k].amount === 0) lines.splice(k, 1);
    return { invoice, gross, lines };
  });

  const sum = (kind: BillLineKind) => round2(groups.reduce((s, g) => s + g.lines.filter((l) => l.kind === kind).reduce((t, l) => t + l.amount, 0), 0));
  return {
    groups,
    totals: {
      gross: round2(groups.reduce((s, g) => s + g.gross, 0)),
      retained: sum('retained'),
      royaltyIncome: sum('royaltyIncome'),
      territoryNote: sum('territoryNote'),
      payable: sum('payment'),
    },
  };
}

/** Lines entered in Create bill, grouped under their invoice (hand-added lines go under the first). */
function storedLines(lines: QboBillLine[], invoices: Invoice[], f: Pick<Franchise, 'id' | 'name'>): BillLines {
  const groups: BillLineGroup[] = invoices.map((invoice) => ({ invoice, gross: round2(invoiceGross(invoice)), lines: [] }));
  for (const l of lines) {
    const g = groups.find((x) => x.invoice.id === l.invoiceId) ?? groups[0];
    const kind = kindOf(l);
    g.lines.push({ kind, label: l.invoiceId ? kindLabel(kind, f) : l.description || kindLabel(kind, f), qboDescription: l.description, account: accountByCode(l.account, f), amount: round2(l.amount), ...(l.itemId && { itemId: l.itemId }) });
  }
  const all = groups.flatMap((g) => g.lines);
  const sum = (kind: BillLineKind) => round2(all.filter((l) => l.kind === kind).reduce((t, l) => t + l.amount, 0));
  return {
    groups,
    totals: {
      gross: round2(groups.reduce((s, g) => s + g.gross, 0)),
      retained: sum('retained'),
      royaltyIncome: sum('royaltyIncome'),
      territoryNote: sum('territoryNote'),
      // A hand-entered bill totals every line.
      payable: round2(all.reduce((t, l) => t + l.amount, 0)),
    },
  };
}

/** A bill line with exactly the QuickBooks bill fields (Category/Account through Customer/Project). */
export type QboLineView = {
  account: QboAccount;
  productService?: string;
  quantity?: number;
  rate?: number;
  description: string;
  amount: number;
  billable?: boolean;
  customerId?: string;
};

/**
 * The bill's lines as QuickBooks holds them: the lines entered in Create bill when there are any, otherwise
 * the generated account lines, with each invoice's customer as Customer/Project. Nothing beyond those fields.
 */
export function qboLines(b: Bill, invoices: Invoice[], f: Pick<Franchise, 'id' | 'name'>): QboLineView[] {
  if (b.qbo?.lines.length)
    return b.qbo.lines.map((l) => ({
      account: accountByCode(l.account, f),
      productService: l.productService,
      quantity: l.quantity,
      rate: l.rate,
      description: l.description,
      amount: l.amount,
      billable: l.billable,
      customerId: l.customerId,
    }));
  return billLines(b, invoices, f).groups.flatMap((g) =>
    g.lines.map((l) => ({ account: l.account, description: l.qboDescription, amount: l.amount, customerId: g.invoice.companyId })),
  );
}

/* ---------- QuickBooks bill import file ---------- */

/** QuickBooks Online's bill import template, column for column (* = required). */
export const QBO_IMPORT_HEADERS = [
  '*Bill Number',
  '*Vendor',
  'Mailing Address',
  'Terms',
  '*Bill Date',
  'Due Date',
  'Location',
  'Memo',
  '*Type',
  'Category/Account',
  'Product/Service',
  'Quantity',
  'Rate',
  'Description',
  'Amount',
  'Billable',
  'Customer/Project',
  'Tax Rate',
  'Class',
] as const;

/** "2026-11-25" → "11/25/2026", the date format QuickBooks imports. */
function qboDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${m}/${d}/${y}`;
}

/**
 * One row per account line. The first row of a bill carries the header fields (vendor, terms, dates, memo);
 * later rows repeat only the bill number, as in QuickBooks' own template. Bills whose franchise or
 * invoices can't be found are left out and counted in `skipped`.
 */
export function qboImportRows(
  bills: Bill[],
  franchiseOf: (id: string) => Franchise | undefined,
  getInvoice: (id: string) => Invoice | undefined,
  companyName: (id: string) => string = () => '',
): { rows: (string | number)[][]; billCount: number; skipped: number } {
  const rows: (string | number)[][] = [];
  let billCount = 0;
  let skipped = 0;
  const ordered = [...bills].sort((a, b) => a.franchiseId.localeCompare(b.franchiseId) || a.id.localeCompare(b.id, undefined, { numeric: true }));
  for (const bill of ordered) {
    const f = franchiseOf(bill.franchiseId);
    const invoices = billInvoiceIds(bill).map(getInvoice);
    if (!f || invoices.some((i) => !i)) {
      skipped += 1;
      continue;
    }
    const invs = invoices as Invoice[];
    const number = qboBillNumber(bill);
    // Lines from Create bill carry their own product, quantity, rate, billable and customer.
    const stored = bill.qbo?.lines ?? [];
    const lines = stored.length
      ? stored.map((l) => ({ account: accountByCode(l.account, f), qboDescription: l.description, amount: l.amount, extra: l }))
      : billLines(bill, invs, f).groups.flatMap((g) => g.lines.map((l) => ({ ...l, extra: undefined as QboBillLine | undefined })));
    lines.forEach((l, i) => {
      const first = i === 0;
      const x = l.extra;
      rows.push([
        number,
        first ? vendorName(f) : '',
        first ? (bill.qbo?.mailingAddress ?? '') : '',
        first ? billTermsLabel(bill, f) : '',
        first ? qboDate(bill.billDate) : '',
        first ? qboDate(billDueDate(bill, f)) : '',
        first ? (bill.qbo?.location ?? '') : '',
        first ? billMemo(bill, (id) => invs.find((y) => y.id === id)?.number ?? id) : '',
        'Category Details',
        `${l.account.code} ${l.account.name}`,
        x?.productService ?? '',
        x?.quantity ?? '',
        x?.rate ?? '',
        l.qboDescription,
        l.amount.toFixed(2),
        x?.billable ? 'Yes' : '',
        x?.customerId ? companyName(x.customerId) : '',
        '',
        '',
      ]);
    });
    billCount += 1;
  }
  return { rows, billCount, skipped };
}
