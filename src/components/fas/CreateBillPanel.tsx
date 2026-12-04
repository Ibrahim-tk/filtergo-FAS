import { useMemo, useState, type ReactNode } from 'react';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import AddRounded from '@mui/icons-material/AddRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import LockOutlined from '@mui/icons-material/LockOutlined';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import HandshakeOutlined from '@mui/icons-material/HandshakeOutlined';
import StickyNote2Outlined from '@mui/icons-material/StickyNote2Outlined';
import StorefrontOutlined from '@mui/icons-material/StorefrontOutlined';
import PlaceOutlined from '@mui/icons-material/PlaceOutlined';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import type { Bill, Franchise, Invoice, QboBillLine, QboBillMeta } from '../../types/fas';
import { billInvoiceIds } from '../../utils/bills';
import { computePayable, formatMoney, invoiceGross, round2 } from '../../utils/payable';
import { todayIso } from '../../utils/period';
import {
  TERMS_OPTIONS,
  accountOptions,
  addDaysIso,
  billLines,
  invoiceDigits,
  memoFor,
  termsDays,
  payWithinLabel,
  vendorName,
} from '../../utils/qboBill';
import { colors } from '../../theme/tokens';
import { StatusChip } from '../ui/StatusChip';
import { polish } from '../../theme/polish';
import { AccountSelect } from './AccountSelect';

/*
 * Create bill (layout E). Laid out like the Signal prototypes' "Create Property" panel: an 806px right panel,
 * 24/32px padding, a 20/700 title with a grey subtitle, 16/700 section titles split by hairlines, 14/500 grey
 * labels (red * for required) over 44px inputs with a 1px #E6E6E7 border and 8px radius, and Cancel + the
 * primary action at the bottom. Fields follow QuickBooks' bill import columns; everything the franchise and
 * the chosen invoices already tell us is filled in, and the franchise's own fields are locked.
 */

type Props = {
  open: boolean;
  onClose: () => void;
  franchise: Franchise;
  /** The franchise's invoices (any status); only paid, unbilled ones can be picked. */
  invoices: Invoice[];
  /** The franchise's customers, for Customer/Project. */
  customers: { id: string; name: string }[];
  /** FG-00012-008: the number the new bill will get (or the edited bill's number). */
  billNumber: string;
  /**
   * The bill being edited. The same form then reads "Edit Bill", starts from the bill's saved fields and saves
   * onto it, so Create and Edit always share one layout.
   */
  bill?: Bill;
  /** Invoices to start with (e.g. rows selected in the table). */
  initialInvoiceIds?: string[];
  /** Invoice number as shown (US_231640). */
  invoiceNumber: (inv: Invoice) => string;
  onSubmit: (input: { invoiceIds: string[]; billDate: string; qbo: QboBillMeta }) => void;
};

const PANEL_W = 806;
/** Invoice chips shown in the picker before a +N count pill: one row at the panel's width. */
const CHIPS_SHOWN = 5;
/** Line rows rendered at a time; every row is a set of inputs, so hundreds at once freeze the page. */
const LINES_PAGE = 24;
const LABEL = { fontSize: 14, fontWeight: 500, lineHeight: '20px', color: colors.ink600, mb: 0.75 } as const;
/** Smaller inputs inside the line-items grid. */
/** Dense inline input in the line items grid: 32px, 0 10px, radius 6 (SoT §6). */
const CELL_SX = {
  '& .MuiOutlinedInput-root': {
    height: polish.control.sm,
    borderRadius: '6px',
    fontSize: 13,
    color: colors.ink,
    bgcolor: colors.paper,
    '& fieldset': { borderColor: colors.line },
    '&:hover fieldset': { borderColor: colors.ink400 },
    '&.Mui-focused fieldset': { borderColor: colors.green, borderWidth: 1 },
  },
  '& .MuiOutlinedInput-input': { px: 1.25 },
} as const;

function Field({ label, required, children, helper }: { label: string; required?: boolean; children: ReactNode; helper?: ReactNode }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography component="label" sx={{ ...LABEL, display: 'block' }}>
        {label}
        {required && (
          <Box component="span" sx={{ color: colors.red, ml: 0.25 }}>
            *
          </Box>
        )}
      </Typography>
      {children}
      {helper && <Typography sx={{ mt: 0.5, fontSize: 12, lineHeight: '18px', color: colors.ink600 }}>{helper}</Typography>}
    </Box>
  );
}

function Section({ title, aside, children, last }: { title: string; aside?: ReactNode; children: ReactNode; last?: boolean }) {
  return (
    <Box component="section" sx={{ py: 3, borderBottom: last ? 'none' : `1px solid ${colors.line}` }}>
      <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 2, mb: 2 }}>
        <Typography component="h3" sx={{ fontSize: 16, fontWeight: 700, lineHeight: '24px', color: colors.ink }}>
          {title}
        </Typography>
        {aside}
      </Box>
      {children}
    </Box>
  );
}

/* ---------- Bill details: labelled inputs on a soft grey card ---------- */

/** Label (with its small icon, or a lock on locked fields) over the input. */
function Summary({
  label,
  required,
  locked,
  icon,
  aside,
  children,
}: {
  label: string;
  required?: boolean;
  locked?: boolean;
  /** Small icon before the label (a lock replaces it on locked fields). */
  icon?: typeof LockOutlined;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const Icon = locked ? LockOutlined : icon;
  return (
    <Box sx={{ minWidth: 0 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.75 }}>
        <Typography component="span" sx={{ display: 'inline-flex', alignItems: 'center', fontSize: 14, fontWeight: 500, lineHeight: '20px', color: colors.ink600 }}>
          {Icon && <Icon aria-hidden sx={{ fontSize: 15, color: colors.ink500, mr: 0.5 }} />}
          {label}
          {required && (
            <Box component="span" sx={{ color: colors.red, ml: 0.25 }}>
              *
            </Box>
          )}
        </Typography>
        {aside}
      </Box>
      {children}
    </Box>
  );
}

/** 44px white input with the #E6E6E7 border and 8px radius; locked ones read grey. */
const FIELD_SX = {
  '& .MuiOutlinedInput-root': {
    height: 44,
    borderRadius: '8px',
    fontSize: 14,
    color: colors.ink,
    bgcolor: colors.paper,
    '& fieldset': { borderColor: colors.line },
    '&:hover fieldset': { borderColor: colors.ink400 },
    '&.Mui-focused fieldset': { borderColor: colors.green, borderWidth: 1 },
  },
  '& .MuiOutlinedInput-input': { px: 1.5 },
  '& .MuiOutlinedInput-input[readonly]': { color: colors.ink500, cursor: 'default' },
} as const;

let lineSeq = 0;
const newId = () => `ln-${Date.now().toString(36)}-${(lineSeq += 1)}`;

/** The four account lines an invoice brings to a bill (same split as the bill panel). */
function linesFor(inv: Invoice): QboBillLine[] {
  const p = computePayable(invoiceGross(inv), inv.royaltyPct, inv.feePct, inv.serviceFeePct);
  const no = invoiceDigits(inv.number);
  const base = { invoiceId: inv.id, customerId: inv.companyId, billable: false };
  const out: QboBillLine[] = [
    { ...base, id: newId(), account: '28000', description: `${no} Payment`, amount: p.payable },
    { ...base, id: newId(), account: '28000', description: `${no} Royalty/Service Fee`, amount: round2(p.royalty + p.fees + p.service) },
    { ...base, id: newId(), account: '450200', description: `${no} Royalty/Service Fee`, amount: -round2(p.royalty + p.service) },
  ];
  if (p.fees > 0) out.push({ ...base, id: newId(), account: '170012', description: `Invoice ${no} Territory Sales`, amount: -p.fees });
  // A 0% invoice (e.g. "Other" before rates are set) gets only its payment line.
  return out.filter((l, i) => i === 0 || l.amount !== 0);
}

export function CreateBillPanel(props: Props) {
  return (
    <Drawer
      anchor="right"
      open={props.open}
      onClose={props.onClose}
      slotProps={{ backdrop: { sx: { backgroundColor: 'rgba(38, 37, 39, 0.28)' } } }}
      PaperProps={{ sx: { width: { xs: '100%', md: PANEL_W }, maxWidth: '100%', boxShadow: '-8px 0 24px rgba(16, 24, 40, 0.08)' } }}
    >
      {/* Mounted only while open, so each opening starts from fresh, prefilled values. */}
      {props.open && <CreateBillForm {...props} />}
    </Drawer>
  );
}

function CreateBillForm({ onClose, franchise, invoices, customers, billNumber, bill, initialInvoiceIds = [], invoiceNumber, onSubmit }: Props) {
  const editing = !!bill;
  const saved = bill?.qbo;
  // Editing: the bill's own invoices stay pickable alongside the paid, unbilled ones.
  const own = useMemo(() => new Set(bill ? billInvoiceIds(bill) : []), [bill]);
  const billable = useMemo(
    () =>
      invoices
        .filter((i) => i.paidStatus === 'paid' && (i.status !== 'processed' || own.has(i.id)))
        .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate)),
    [invoices, own],
  );
  const byId = useMemo(() => new Map(invoices.map((i) => [i.id, i])), [invoices]);
  const startIds = (bill ? billInvoiceIds(bill) : initialInvoiceIds).filter((id) => billable.some((i) => i.id === id));
  const startMemo = memoFor(startIds.map((id) => byId.get(id)!.number));
  // Editing: each of the bill's own invoices keeps the lines the bill already has (an installment bill covers only
  // part of its invoice), so re-adding one restores those lines and the payout check uses the bill's share.
  const ownLines = useMemo(() => {
    const m = new Map<string, QboBillLine[]>();
    if (!bill) return m;
    const ownInvoices = billInvoiceIds(bill).map((id) => byId.get(id)).filter((i): i is Invoice => !!i);
    for (const g of billLines(bill, ownInvoices, franchise).groups)
      m.set(
        g.invoice.id,
        g.lines.map((l) => ({ id: newId(), invoiceId: g.invoice.id, customerId: g.invoice.companyId, billable: false, account: l.account.code, description: l.qboDescription, amount: l.amount })),
      );
    return m;
  }, [bill, byId, franchise]);
  const linesOf = (id: string) => ownLines.get(id)?.map((l) => ({ ...l, id: newId() })) ?? linesFor(byId.get(id)!);
  const payoutOf = (i: Invoice) => {
    const own = ownLines.get(i.id);
    return own ? own.reduce((t, l) => t + l.amount, 0) : computePayable(invoiceGross(i), i.royaltyPct, i.feePct, i.serviceFeePct).payable;
  };

  const [invoiceIds, setInvoiceIds] = useState<string[]>(startIds);
  const [billDate, setBillDate] = useState(bill?.billDate ?? todayIso());
  const [terms, setTerms] = useState(saved?.termsDays ?? termsDays(franchise));
  const [memo, setMemo] = useState<string | null>(saved && saved.memo !== startMemo ? saved.memo : null); // null: follows the invoices
  const [location, setLocation] = useState(saved ? (saved.location ?? '') : (franchise.territory ?? ''));
  // "Other" bills pay no franchise, so the vendor is typed per bill.
  const other = !!franchise.isOther;
  const [vendor, setVendor] = useState(saved?.vendor ?? '');
  const [lines, setLines] = useState<QboBillLine[]>(() => saved?.lines ?? startIds.flatMap(linesOf));
  const [linesShown, setLinesShown] = useState(LINES_PAGE);

  const accounts = accountOptions(franchise);
  const picked = invoiceIds.map((id) => byId.get(id)).filter((i): i is Invoice => !!i);
  const autoDue = addDaysIso(billDate, terms);
  const autoMemo = memoFor(picked.map((i) => i.number));
  const total = round2(lines.reduce((t, l) => t + (Number.isFinite(l.amount) ? l.amount : 0), 0));
  const expected = round2(picked.reduce((t, i) => t + payoutOf(i), 0));
  const off = picked.length > 0 && Math.abs(total - expected) > 0.005;

  /** Keeps edited lines for invoices still picked, adds lines for new ones, drops lines of removed ones. */
  const pickInvoices = (ids: string[]) => {
    setInvoiceIds(ids);
    setLines((prev) => {
      const kept = prev.filter((l) => !l.invoiceId || ids.includes(l.invoiceId));
      const have = new Set(kept.map((l) => l.invoiceId));
      const added = ids.filter((id) => !have.has(id)).flatMap(linesOf);
      return [...kept, ...added];
    });
  };
  /**
   * An invoice line's amount follows its account, worked out from that invoice's figures:
   *   28000  → the payout for the invoice's payment line (or when it has none left); otherwise royalty + fees collected
   *   450200 → −(royalty + service fee)      170012 territory note → −territory fee
   * Moving a line to another account sets its amount and description to that account's share of the invoice.
   * Lines added by hand keep the amount typed in.
   */
  const changeAccount = (line: QboBillLine, account: string) => {
    const inv = line.invoiceId ? byId.get(line.invoiceId) : undefined;
    if (!inv) return patch(line.id, { account });
    const tpl = linesOf(inv.id);
    const isPay = (l: Pick<QboBillLine, 'description'>) => /payment/i.test(l.description);
    const pay = tpl.find((l) => l.account === '28000' && isPay(l))?.amount ?? 0;
    const retained = tpl.find((l) => l.account === '28000' && !isPay(l))?.amount ?? 0;
    const income = -(tpl.find((l) => l.account === '450200')?.amount ?? 0);
    const territory = round2(retained - income);
    const no = invoiceDigits(inv.number);
    const next =
      account === '450200'
        ? { amount: -income, description: `${no} Royalty/Service Fee` }
        : account === '28000'
          ? // The payment line, or the invoice's payment line moved away and coming back.
            isPay(line) || !lines.some((l) => l.id !== line.id && l.invoiceId === inv.id && l.account === '28000' && isPay(l))
            ? { amount: pay, description: `${no} Payment` }
            : { amount: retained, description: `${no} Royalty/Service Fee` }
          : { amount: -territory, description: `Invoice ${no} Territory Sales` };
    patch(line.id, { account, ...next });
  };
  const patch = (id: string, change: Partial<QboBillLine>) =>
    setLines((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l;
        const next = { ...l, ...change };
        // Quantity × rate fills the amount when both are set.
        if (('quantity' in change || 'rate' in change) && next.quantity != null && next.rate != null) next.amount = round2(next.quantity * next.rate);
        return next;
      }),
    );
  // A new line goes on top, so it is in view even when only the first page of lines is shown.
  const addLine = () =>
    setLines((prev) => [{ id: newId(), account: '28000', description: '', amount: 0, billable: false, customerId: picked[0]?.companyId }, ...prev]);

  const valid = !!billDate && picked.length > 0 && lines.length > 0 && lines.every((l) => l.account && Number.isFinite(l.amount)) && (!other || !!vendor.trim());
  const submit = () =>
    onSubmit({
      invoiceIds,
      billDate,
      qbo: {
        termsDays: terms,
        // The due date always follows bill date + payment due; there is no separate due date field.
        dueDate: autoDue,
        memo: memo ?? autoMemo,
        ...(other && { vendor: vendor.trim() }),
        ...(location && { location }),
        // No mailing address field; an edited bill keeps one it already had.
        ...(saved?.mailingAddress && { mailingAddress: saved.mailingAddress }),
        lines,
      },
    });

  // SoT §9/§4/§3: white 44px header in 12/500/18 #5B5B5F, 48px rows (32px inline inputs, §6), one #E6E6E7 rule.
  // Header text sits 16px in, level with the text inside the inputs below (6px cell + 10px input padding).
  const th = { height: 44, px: 2, py: 0, fontSize: 12, fontWeight: 500, lineHeight: '18px', color: polish.headText, textAlign: 'left', whiteSpace: 'nowrap', bgcolor: colors.paper, borderBottom: `1px solid ${colors.line}` } as const;
  const td = { px: 0.75, py: 1, borderBottom: `1px solid ${colors.line}`, verticalAlign: 'middle' } as const;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 4, pt: 3 }}>
        {/* Title */}
        <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}>
          <Box>
            <Typography component="h2" sx={{ fontSize: 20, fontWeight: 700, lineHeight: '28px', color: colors.ink }}>
              {editing ? 'Edit Bill' : 'Create a New Bill'}
            </Typography>
          </Box>
          <Tooltip title="Close">
            <IconButton onClick={onClose} aria-label="Close" size="small" sx={{ width: 32, height: 32, color: colors.ink }}>
              <CloseRounded fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>

        {/* Bill details: prefilled fields on a soft grey card; the franchise's own fields are locked. */}
        <Box component="section" sx={{ mt: 3, mb: 1, bgcolor: colors.surface, borderRadius: '12px', px: 2.5, py: 2.5 }}>
          <Typography component="h3" sx={{ fontSize: 16, fontWeight: 700, lineHeight: '24px', color: colors.ink, mb: 2 }}>
            Bill details
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, minmax(0, 1fr))' }, columnGap: 2, rowGap: 2 }}>
            <Summary label="Bill Number" required locked>
              <Tooltip title="Numbered automatically for this franchise" placement="top-start">
                <TextField fullWidth value={billNumber} sx={FIELD_SX} slotProps={{ htmlInput: { readOnly: true, 'aria-label': 'Bill Number' } }} />
              </Tooltip>
            </Summary>
            <Box sx={{ gridColumn: { sm: 'span 2' }, minWidth: 0 }}>
              {other ? (
                <Summary icon={StorefrontOutlined} label="Vendor" required>
                  <TextField fullWidth value={vendor} placeholder="Who this bill pays" onChange={(e) => setVendor(e.target.value)} sx={FIELD_SX} slotProps={{ htmlInput: { 'aria-label': 'Vendor' } }} />
                </Summary>
              ) : (
                <Summary label="Vendor (Franchise)" required locked>
                  <Tooltip title="The franchise this bill pays" placement="top-start">
                    <TextField fullWidth value={vendorName(franchise)} sx={FIELD_SX} slotProps={{ htmlInput: { readOnly: true, 'aria-label': 'Vendor' } }} />
                  </Tooltip>
                </Summary>
              )}
            </Box>
            <Summary icon={CalendarTodayOutlined} label="Bill Date" required>
              <TextField fullWidth type="date" value={billDate} onChange={(e) => e.target.value && setBillDate(e.target.value)} sx={FIELD_SX} slotProps={{ htmlInput: { 'aria-label': 'Bill Date' } }} />
            </Summary>
            {/* QuickBooks calls this Terms ("Net 10"); the bill's due date follows from it, so it is not shown here. */}
            <Summary icon={HandshakeOutlined} label="Payment due">
              <TextField select fullWidth value={String(terms)} onChange={(e) => setTerms(Number(e.target.value))} sx={FIELD_SX} slotProps={{ htmlInput: { 'aria-label': 'Payment due' } }}>
                {TERMS_OPTIONS.map((d) => (
                  <MenuItem key={d} value={String(d)} sx={{ fontSize: 14 }}>
                    {payWithinLabel(d)}
                  </MenuItem>
                ))}
              </TextField>
            </Summary>
            <Summary icon={PlaceOutlined} label="Location">
              <TextField
                select
                fullWidth
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                sx={FIELD_SX}
                slotProps={{ select: { displayEmpty: true }, htmlInput: { 'aria-label': 'Location' } }}
              >
                <MenuItem value="" sx={{ fontSize: 14 }}>
                  None
                </MenuItem>
                {franchise.territory && (
                  <MenuItem value={franchise.territory} sx={{ fontSize: 14 }}>
                    {franchise.territory}
                  </MenuItem>
                )}
              </TextField>
            </Summary>
            <Box sx={{ gridColumn: '1 / -1', minWidth: 0 }}>
              <Summary icon={StickyNote2Outlined} label="Memo">
                <TextField fullWidth value={memo ?? autoMemo} placeholder="Add memo" onChange={(e) => setMemo(e.target.value)} sx={FIELD_SX} slotProps={{ htmlInput: { 'aria-label': 'Memo' } }} />
              </Summary>
            </Box>
          </Box>
        </Box>

        {/* Invoices */}
        <Section
          title="Invoices"
          last={!picked.length}
          aside={
            billable.length > 0 && (
              <ButtonBase
                onClick={() => pickInvoices(billable.map((i) => i.id))}
                disabled={invoiceIds.length === billable.length}
                sx={{ fontSize: 14, fontWeight: 500, color: colors.greenText, fontFamily: 'inherit', '&.Mui-disabled': { color: colors.ink500 } }}
              >
                Add all unbilled ({billable.length})
              </ButtonBase>
            )
          }
        >
          <Field label="Paid invoices to bill" required helper={billable.length ? `${picked.length} of ${billable.length} paid invoices` : 'No paid invoices are waiting to be billed.'}>
            <Autocomplete
              multiple
              disableCloseOnSelect
              options={billable}
              value={picked}
              onChange={(_, v) => pickInvoices(v.map((i) => i.id))}
              getOptionLabel={(i) => invoiceNumber(i)}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              renderOption={(p, i, { selected }) => {
                const { key, ...rest } = p as typeof p & { key: string };
                return (
                  <li key={key} {...rest}>
                    <Checkbox size="small" checked={selected} sx={{ mr: 1, p: 0.5, '&.Mui-checked': { color: colors.green } }} />
                    <Box sx={{ flex: 1, minWidth: 0, display: 'flex', justifyContent: 'space-between', gap: 2, fontSize: 13 }}>
                      <span>
                        <strong>{invoiceNumber(i)}</strong>
                        <Box component="span" sx={{ color: colors.ink600 }}>
                          {' '}
                          · {customers.find((c) => c.id === i.companyId)?.name ?? ''}
                        </Box>
                      </span>
                      <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatMoney(invoiceGross(i))}</span>
                    </Box>
                  </li>
                );
              }}
              renderInput={(params) => <TextField {...params} placeholder={picked.length ? '' : 'Pick invoices'} />}
              renderTags={(value, getTagProps) => {
                const rest = value.length - CHIPS_SHOWN;
                return [
                  ...value.slice(0, CHIPS_SHOWN).map((i, index) => {
                    const { key, ...tag } = getTagProps({ index });
                    return <Chip key={key} size="small" label={invoiceNumber(i)} {...tag} />;
                  }),
                  rest > 0 && (
                    <Tooltip key="more" title={`${rest} more ${rest === 1 ? 'invoice' : 'invoices'}`}>
                      <Chip size="small" label={`+${rest}`} sx={{ bgcolor: colors.paper, border: `1px solid ${colors.line}`, fontWeight: 600, color: colors.ink700 }} />
                    </Tooltip>
                  ),
                ];
              }}
              sx={{
                '& .MuiOutlinedInput-root': {
                  minHeight: 44,
                  borderRadius: '8px',
                  fontSize: 14,
                  py: '4px !important',
                  '& fieldset': { borderColor: colors.line },
                  '&:hover fieldset': { borderColor: colors.ink400 },
                  '&.Mui-focused fieldset': { borderColor: colors.green, borderWidth: 1 },
                },
              }}
            />
          </Field>
        </Section>

        {/* Line items: only once an invoice is picked, since the lines come from the invoices. */}
        {picked.length > 0 && (
        <Section
          title="Line Items"
          last
          aside={
            <Button variant="text" size="small" startIcon={<AddRounded />} onClick={addLine} sx={{ color: colors.greenText, fontWeight: 500, textTransform: 'none' }}>
              Add line
            </Button>
          }
        >
          {lines.length === 0 ? (
            <Box sx={{ py: 3, textAlign: 'center', fontSize: 14, color: colors.ink600, border: `1px dashed ${colors.line}`, borderRadius: '8px' }}>
              No lines. Use Add line to add one.
            </Box>
          ) : (
            <Box sx={{ border: `1px solid ${colors.line}`, borderRadius: '8px', overflowX: 'auto' }}>
              <Box component="table" sx={{ borderCollapse: 'collapse', tableLayout: 'fixed', width: '100%' }}>
                <thead>
                  <tr>
                    <Box component="th" sx={{ ...th, width: 108, pl: 1.5 }}>Invoice</Box>
                    <Box component="th" sx={{ ...th, width: 200 }}>Customer/Project</Box>
                    <Box component="th" sx={th}>Category/Account</Box>
                    <Box component="th" sx={{ ...th, width: 110, textAlign: 'right' }}>
                      <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                        Amount
                        <Tooltip title="These amounts come from the invoice and can't be changed. To adjust the bill, use Add line.">
                          <InfoOutlined aria-label="About line amounts" sx={{ fontSize: 14, color: colors.ink500, cursor: 'help' }} />
                        </Tooltip>
                      </Box>
                    </Box>
                    <Box component="th" sx={{ ...th, width: 44 }} aria-label="Remove" />
                  </tr>
                </thead>
                <tbody>
                  {lines.slice(0, linesShown).map((l, i, shown) => {
                    // One rule per invoice: lines of the same invoice run together, the rule falls after its last line.
                    const cell = l.invoiceId && shown[i + 1]?.invoiceId === l.invoiceId ? { ...td, borderBottom: 0 } : td;
                    return (
                    <tr key={l.id}>
                      {/* Invoice tag on the first line of each invoice's group (as in bill view B); a dash marks a line added by hand. */}
                      <Box component="td" sx={{ ...cell, pl: 1.5 }}>
                        {l.invoiceId ? (
                          l.invoiceId !== shown[i - 1]?.invoiceId && byId.get(l.invoiceId) ? (
                            <Tooltip title={`${customers.find((c) => c.id === byId.get(l.invoiceId!)!.companyId)?.name ?? ''} · invoice ${formatMoney(invoiceGross(byId.get(l.invoiceId)!))}`} placement="top-start">
                              <span>
                                <StatusChip tone="neutral" label={invoiceNumber(byId.get(l.invoiceId)!)} />
                              </span>
                            </Tooltip>
                          ) : null
                        ) : (
                          <Tooltip title="Added by hand" placement="top-start">
                            <Box component="span" sx={{ fontSize: 13, color: colors.ink500 }}>
                              —
                            </Box>
                          </Tooltip>
                        )}
                      </Box>
                      <Box component="td" sx={cell}>
                        <TextField
                          select
                          fullWidth
                          value={l.customerId ?? ''}
                          onChange={(e) => patch(l.id, { customerId: e.target.value || undefined })}
                          sx={CELL_SX}
                          slotProps={{ select: { displayEmpty: true } }}
                          aria-label="Customer/Project"
                        >
                          <MenuItem value="" sx={{ fontSize: 13, color: colors.ink500 }}>
                            None
                          </MenuItem>
                          {customers.map((c) => (
                            <MenuItem key={c.id} value={c.id} sx={{ fontSize: 13 }}>
                              {c.name}
                            </MenuItem>
                          ))}
                        </TextField>
                      </Box>
                      <Box component="td" sx={cell}>
                        <AccountSelect
                          value={l.account}
                          onChange={(code) => changeAccount(l, code)}
                          options={accounts}
                          ariaLabel="Category/Account"
                          display="full"
                          sx={{ ...CELL_SX, '& .MuiAutocomplete-inputRoot.MuiOutlinedInput-root': { py: 0, pl: 1 }, '& .MuiAutocomplete-input.MuiOutlinedInput-input': { p: '0 !important' } }}
                        />
                      </Box>
                      <Box component="td" sx={cell}>
                        {/* Lines from an invoice are locked to it; only a line added by hand takes a typed amount. */}
                        {l.invoiceId ? (
                          <Box sx={{ height: polish.control.sm, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', px: 1.25, fontSize: 13, color: colors.ink700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                            {l.amount < 0 ? '−' : ''}
                            {formatMoney(Math.abs(l.amount))}
                          </Box>
                        ) : (
                        <TextField
                          type="number"
                          fullWidth
                          value={Number.isFinite(l.amount) ? l.amount : ''}
                          onChange={(e) => patch(l.id, { amount: e.target.value === '' ? Number.NaN : Number(e.target.value) })}
                          sx={{ ...CELL_SX, '& input': { textAlign: 'right', fontVariantNumeric: 'tabular-nums' } }}
                          slotProps={{ htmlInput: { 'aria-label': 'Amount', step: '0.01' } }}
                        />
                        )}
                      </Box>
                      <Box component="td" sx={{ ...cell, textAlign: 'center' }}>
                        <Tooltip title="Remove line">
                          <IconButton size="small" aria-label="Remove line" onClick={() => setLines((prev) => prev.filter((x) => x.id !== l.id))} sx={{ color: colors.ink600, '&:hover': { color: colors.red, bgcolor: colors.redSoft } }}>
                            <DeleteOutlineRounded fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    </tr>
                    );
                  })}
                </tbody>
              </Box>
            </Box>
          )}
          {lines.length > linesShown && (
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 1.25, fontSize: 13, color: colors.ink600 }}>
              <span>
                Showing {linesShown} of {lines.length} lines
              </span>
              <ButtonBase onClick={() => setLinesShown((n) => n + LINES_PAGE)} sx={{ fontSize: 13, fontWeight: 500, color: colors.greenText, fontFamily: 'inherit' }}>
                Show {Math.min(LINES_PAGE, lines.length - linesShown)} more
              </ButtonBase>
            </Box>
          )}
        </Section>
        )}
      </Box>

      {/* Footer: the bill total checked against the invoices' payout, then the actions. */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, px: 4, pt: 2.5, pb: 3, borderTop: `1px solid ${colors.line}`, flexShrink: 0 }}>
        <Box sx={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'baseline', gap: 1 }}>
          <Typography sx={{ fontSize: 14, fontWeight: 500, color: colors.ink600 }}>Bill total</Typography>
          <Typography sx={{ fontSize: 22, fontWeight: 700, lineHeight: '28px', letterSpacing: '-0.01em', color: colors.ink, fontVariantNumeric: 'tabular-nums' }}>
            {formatMoney(total)}
          </Typography>
          {/* No caption line; only an edited total that no longer matches the invoices gets a quiet flag. */}
          {off && (
            <Tooltip title={`Differs from the invoices' payout of ${formatMoney(expected)}`}>
              <InfoOutlined aria-label={`Differs from the invoices' payout of ${formatMoney(expected)}`} sx={{ fontSize: 16, color: colors.amber, alignSelf: 'center' }} />
            </Tooltip>
          )}
        </Box>
        <Button
          variant="outlined"
          onClick={onClose}
          sx={{ height: 38, px: 1.75, borderRadius: '8px', borderColor: colors.line, color: colors.ink800, bgcolor: colors.paper, fontSize: 14, fontWeight: 500, textTransform: 'none', '&:hover': { borderColor: colors.line, bgcolor: colors.surface } }}
        >
          Cancel
        </Button>
        <Button
          variant="contained"
          disabled={!valid}
          onClick={submit}
          sx={{ height: 38, px: 1.75, borderRadius: '8px', fontSize: 14, fontWeight: 500, textTransform: 'none', boxShadow: 'none' }}
        >
          {editing ? 'Save changes' : 'Create Bill'}
        </Button>
      </Box>
    </Box>
  );
}
