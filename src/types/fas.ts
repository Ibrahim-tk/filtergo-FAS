export type InvoiceStatus = 'unprocessed' | 'processed';
export type BillStatus = 'pending' | 'synced' | 'failed';
export type InvoicePaidStatus = 'paid' | 'unpaid';
export type SettingsAccess = 'read' | 'write';

export type LineItem = {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  tax: number;
};

export type Invoice = {
  id: string;
  number: string;
  franchiseId: string;
  companyId: string;
  invoiceDate: string;
  dueDate: string;
  paidStatus: InvoicePaidStatus;
  status: InvoiceStatus;
  source: 'QuickBooks' | 'Stripe' | 'Bank' | 'Manual';
  stripePayoutId?: string;
  lineItems: LineItem[];
  royaltyPct: number;
  feePct: number;
  /** Service fee %, deducted from the payable alongside royalty and territory fee. */
  serviceFeePct?: number;
  territory?: string;
  /** Sales tax rate QuickBooks applied (tax-inclusive amounts); shown beside the invoice's sales tax. */
  salesTaxPct?: number;
  /** The franchise owner confirmed the service was rendered (portal), YYYY-MM-DD, and who did. */
  ownerApprovedOn?: string;
  ownerApprovedBy?: string;
};

export type Company = {
  id: string;
  franchiseId: string;
  name: string;
};

export type Franchise = {
  id: string;
  name: string;
  territory: string;
  royaltyPct?: number;
  feePct?: number;
  serviceFeePct?: number;
  /** Legal name on the QuickBooks vendor ("Unless He Builds LLC"); the vendor shows just FG-XXXXX without it. */
  vendorName?: string;
  /** Payment terms in days (Net 10 when absent). */
  termsDays?: number;
  /** Bill due date: days after the bill date (10 when absent). Sets each bill's due date. */
  billDueDays?: number;
  /**
   * The QuickBooks vendor its bills are made out to, when it isn't the franchise's own (one owner holding several
   * franchises: each franchise is still billed on its own, every bill in the owner's vendor name).
   */
  vendor?: Vendor;
  /** "Other": the bucket for invoices that belong to no franchise; rates are set per invoice, not here. */
  isOther?: boolean;
};

/** A QuickBooks vendor record: FG-00012 Unless He Builds LLC. */
export type Vendor = { code: string; name?: string };

export type Bill = {
  id: string;
  /** QuickBooks bill number: the vendor code, then that vendor's count (FG-00012-008). Set once, when the bill is created. */
  number?: string;
  /** First (or only) source invoice. */
  invoiceId: string;
  /** All source invoices when several were combined into one bill. */
  invoiceIds?: string[];
  franchiseId: string;
  /** First (or only) company. */
  companyId: string;
  /** All distinct companies when the bill combines several invoices. */
  companyIds?: string[];
  amount: number;
  royalty: number;
  fees: number;
  /** Service fee deducted (0 / absent when none applies). */
  service?: number;
  gross: number;
  status: BillStatus;
  errorMessage?: string;
  invoiceDate: string;
  billDate: string;
  payDate?: string;
  /** Date the franchise was paid for this bill (marked per invoice, so every bill of an invoice shares it). */
  paidOn?: string;
  /** Date the bill was approved for payout (layout C). */
  approvedOn?: string;
  /** Part of the payout paid so far while the bill isn't fully paid (a partial payment); the rest is still open. */
  paidAmount?: number;
  /** Set when the invoice is paid out over several bills (installment plan). */
  installment?: BillInstallment;
  /** QuickBooks bill fields from Create bill; when set they replace the generated terms, memo and lines. */
  qbo?: QboBillMeta;
};

/** One account line of a bill as entered in Create bill (QuickBooks "Category Details"). */
export type QboBillLine = {
  id: string;
  /** Invoice the line comes from; empty for a line added by hand. */
  invoiceId?: string;
  /** Edit bill: a bill-wide item added to every invoice; its lines share this id (one description, one account). */
  itemId?: string;
  /** Account code (28000, 450200, 170012); empty until one is chosen. */
  account: string;
  productService?: string;
  quantity?: number;
  rate?: number;
  description: string;
  amount: number;
  billable?: boolean;
  /** Customer (company) the line is for. */
  customerId?: string;
};

/** The QuickBooks bill fields set in Create bill (layout E); absent on bills made by processing invoices. */
export type QboBillMeta = {
  termsDays: number;
  dueDate: string;
  memo: string;
  /** Vendor typed in Create bill; only "Other" bills have one (franchise bills pay the franchise). */
  vendor?: string;
  location?: string;
  mailingAddress?: string;
  lines: QboBillLine[];
};

export type BillInstallment = {
  /** 1-based position in the plan. */
  index: number;
  /** Planned number of installments for the invoice. */
  count: number;
  /** Full invoice amounts the plan covers (sum of every installment, billed or not). */
  planTotal: { gross: number; royalty: number; fees: number; amount: number };
};

export type FeeDefaults = {
  royaltyPct: number;
  feePct: number;
  serviceFeePct?: number;
};

export type BillOccurrence = 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'custom';

/** Bill schedule (global, or a franchise's own): on each run, every franchise it covers gets one bill for its remaining (paid, unbilled) invoices. */
export type BillSchedule = {
  occurrence: BillOccurrence;
  /** Weekly and every two weeks: 0 = Sunday … 6 = Saturday. */
  weekday: number;
  /** Custom: the weekdays it runs on every week (0 = Sunday … 6 = Saturday). */
  weekdays: number[];
  /** Monthly: day of the month, 1–28, or 0 for the last day. */
  monthDay: number;
  /** First date the schedule can run, YYYY-MM-DD. */
  startDate: string;
  /** Time of day the run happens, HH:MM (24-hour, in the schedule's time zone). */
  time: string;
  /** IANA time zone the schedule runs in (Central Time when absent). */
  timeZone?: string;
};

/** The QuickBooks Online company the app syncs bills with. */
export type QboConnection = {
  connected: boolean;
  company: string;
  /** Last sync, ISO timestamp. */
  lastSync?: string;
};

/** One line of a franchise's line items preset (Settings): which account each part of an invoice posts to. */
export type PresetLine = {
  id: string;
  /** Standard parts follow the rates; a custom line takes its own rate of the invoice. */
  kind: 'payment' | 'retained' | 'royaltyIncome' | 'territoryNote' | 'custom';
  description: string;
  /** Account code (28000, 450200, 170012); empty until one is chosen. */
  account: string;
  /** Custom lines only: percent of the invoice (negative for a credit). */
  ratePct?: number;
};

export type FeeOverride = {
  id: string;
  franchiseId: string;
  territory?: string;
  royaltyPct: number;
  feePct: number;
  serviceFeePct?: number;
  /** The franchise's line items preset; the standard set when absent. */
  presetLines?: PresetLine[];
  /** The franchise's own bill schedule; it follows the global schedule when absent. */
  billSchedule?: BillSchedule;
  /** Whether each rate is a percent of the invoice (default) or a flat dollar amount per invoice. */
  royaltyType?: RateType;
  feeType?: RateType;
  serviceType?: RateType;
};

export type RateType = 'percent' | 'amount';

export type AuditEntry = {
  id: string;
  at: string;
  who: string;
  scope: string;
  before: FeeDefaults;
  after: FeeDefaults;
  /** Any other action (an invoice approved, a QuickBooks sync), written out; rate changes leave it empty. */
  note?: string;
};

export type UserProfile = {
  name: string;
  email: string;
  role: string;
};

export type PayableBreakdown = {
  gross: number;
  royalty: number;
  fees: number;
  service: number;
  payable: number;
};

export type PeriodKey = '7d' | '30d' | '90d' | 'ytd' | 'all';
