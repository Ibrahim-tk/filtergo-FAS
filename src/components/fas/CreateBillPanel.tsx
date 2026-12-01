import { useMemo, useState, type ReactNode } from 'react';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Checkbox from '@mui/material/Checkbox';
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
import EventOutlined from '@mui/icons-material/EventOutlined';
import HandshakeOutlined from '@mui/icons-material/HandshakeOutlined';
import MailOutlineRounded from '@mui/icons-material/MailOutlineRounded';
import NotesRounded from '@mui/icons-material/NotesRounded';
import PlaceOutlined from '@mui/icons-material/PlaceOutlined';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import type { Franchise, Invoice, QboBillLine, QboBillMeta } from '../../types/fas';
import { computePayable, formatDate, formatMoney, invoiceGross, round2 } from '../../utils/payable';
import { todayIso } from '../../utils/period';
import {
  TERMS_OPTIONS,
  accountOptions,
  addDaysIso,
  invoiceDigits,
  memoFor,
  termsDays,
  payWithinLabel,
  vendorName,
} from '../../utils/qboBill';
import { colors } from '../../theme/tokens';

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
  /** FG-00001-174: the number the new bill will get. */
  billNumber: string;
  /** Invoices to start with (e.g. rows selected in the table). */
  initialInvoiceIds?: string[];
  /** Invoice number as shown (US_231640). */
  invoiceNumber: (inv: Invoice) => string;
  onCreate: (input: { invoiceIds: string[]; billDate: string; qbo: QboBillMeta }) => void;
};

const PANEL_W = 806;
const LABEL = { fontSize: 14, fontWeight: 500, lineHeight: '20px', color: colors.ink600, mb: 0.75 } as const;
/** Smaller inputs inside the line-items grid. */
const CELL_SX = {
  '& .MuiOutlinedInput-root': {
    height: 36,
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

/* ---------- Compact, inline-editable summary for the prefilled bill fields ---------- */

/** Label over a value, tight: 13px grey label, then the value row. */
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
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.25 }}>
        <Typography component="span" sx={{ display: 'inline-flex', alignItems: 'center', fontSize: 13, fontWeight: 500, lineHeight: '18px', color: colors.ink600 }}>
          {/* Locked fields carry the lock before the label, so the value row reads clean. */}
          {Icon && <Icon aria-hidden sx={{ fontSize: 14, color: colors.ink500, mr: 0.5 }} />}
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

/** Value row shared by every summary field: 32px, text inset 8px so it lines up with its own edit box. */
const VALUE_ROW = { height: 32, px: 1, mx: -1, borderRadius: '6px', display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0, fontSize: 14, fontWeight: 500, color: colors.ink } as const;

function LockedValue({ value, why }: { value: string; why: string }) {
  return (
    <Tooltip title={why} placement="top-start">
      <Box sx={{ ...VALUE_ROW, color: colors.ink500, fontWeight: 400 }} aria-readonly>
        <Box component="span" sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {value}
        </Box>
      </Box>
    </Tooltip>
  );
}

/** Shows the value as text; hover shows a pencil, click swaps in the input. */
function Editable({ label, display, muted, editing, onEdit, children }: { label: string; display: string; muted?: boolean; editing: boolean; onEdit: () => void; children: ReactNode }) {
  if (editing) return <Box sx={{ mx: -1 }}>{children}</Box>;
  return (
    <ButtonBase
      onClick={onEdit}
      aria-label={`Edit ${label}: ${display}`}
      sx={{
        ...VALUE_ROW,
        width: 'calc(100% + 16px)',
        justifyContent: 'flex-start',
        textAlign: 'left',
        fontFamily: 'inherit',
        color: muted ? colors.ink500 : colors.ink,
        fontWeight: muted ? 400 : 500,
        transition: 'background-color 120ms ease',
        '& .pencil': { opacity: 0, transition: 'opacity 120ms ease' },
        '&:hover, &:focus-visible': { bgcolor: colors.surface },
        '&:hover .pencil, &:focus-visible .pencil': { opacity: 1 },
      }}
    >
      <Box component="span" sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {display}
      </Box>
      <EditOutlined className="pencil" sx={{ fontSize: 14, color: colors.ink600, ml: 'auto', flexShrink: 0 }} />
    </ButtonBase>
  );
}

const INLINE_INPUT = {
  '& .MuiOutlinedInput-root': {
    height: 32,
    borderRadius: '6px',
    fontSize: 14,
    fontWeight: 500,
    bgcolor: colors.paper,
    '& fieldset': { borderColor: colors.green },
    '&.Mui-focused fieldset': { borderColor: colors.green, borderWidth: 1 },
  },
  '& .MuiOutlinedInput-input': { px: 1 },
} as const;

function InlineText({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder: string }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const commit = () => {
    onChange(draft.trim());
    setEditing(false);
  };
  return (
    <Editable
      label={label}
      display={value || placeholder}
      muted={!value}
      editing={editing}
      onEdit={() => {
        setDraft(value);
        setEditing(true);
      }}
    >
      <TextField
        autoFocus
        fullWidth
        value={draft}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') setEditing(false);
        }}
        sx={INLINE_INPUT}
        slotProps={{ htmlInput: { 'aria-label': label } }}
      />
    </Editable>
  );
}

function InlineDate({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const [editing, setEditing] = useState(false);
  return (
    <Editable label={label} display={value ? formatDate(value) : 'Pick a date'} muted={!value} editing={editing} onEdit={() => setEditing(true)}>
      <TextField
        autoFocus
        fullWidth
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setEditing(false)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'Escape') setEditing(false);
        }}
        sx={INLINE_INPUT}
        slotProps={{ htmlInput: { 'aria-label': label } }}
      />
    </Editable>
  );
}

function InlineSelect({ value, onChange, label, options }: { value: string; onChange: (v: string) => void; label: string; options: { value: string; label: string }[] }) {
  const [editing, setEditing] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <Editable label={label} display={current?.label ?? 'None'} muted={!value && current?.label === 'None'} editing={editing} onEdit={() => setEditing(true)}>
      <TextField
        select
        fullWidth
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setEditing(false);
        }}
        sx={INLINE_INPUT}
        slotProps={{
          select: { open: editing, onClose: () => setEditing(false), displayEmpty: true, autoFocus: true },
          htmlInput: { 'aria-label': label },
        }}
      >
        {options.map((o) => (
          <MenuItem key={o.value} value={o.value} sx={{ fontSize: 14 }}>
            {o.label}
          </MenuItem>
        ))}
      </TextField>
    </Editable>
  );
}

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
  return out;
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

function CreateBillForm({ onClose, franchise, invoices, customers, billNumber, initialInvoiceIds = [], invoiceNumber, onCreate }: Props) {
  const billable = useMemo(
    () => invoices.filter((i) => i.paidStatus === 'paid' && i.status !== 'processed').sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate)),
    [invoices],
  );
  const byId = useMemo(() => new Map(invoices.map((i) => [i.id, i])), [invoices]);
  const startIds = initialInvoiceIds.filter((id) => billable.some((i) => i.id === id));

  const [invoiceIds, setInvoiceIds] = useState<string[]>(startIds);
  const [billDate, setBillDate] = useState(todayIso());
  const [terms, setTerms] = useState(termsDays(franchise));
  const [dueDate, setDueDate] = useState<string | null>(null); // null: follows bill date + terms
  const [memo, setMemo] = useState<string | null>(null); // null: follows the invoices
  const [location, setLocation] = useState(franchise.territory ?? '');
  const [mailing, setMailing] = useState('');
  const [lines, setLines] = useState<QboBillLine[]>(() => startIds.flatMap((id) => linesFor(byId.get(id)!)));

  const accounts = accountOptions(franchise);
  const products = useMemo(
    () => [...new Set(invoices.flatMap((i) => i.lineItems.map((li) => li.description.split(' - ')[0].trim())))].filter(Boolean).sort(),
    [invoices],
  );
  const picked = invoiceIds.map((id) => byId.get(id)).filter((i): i is Invoice => !!i);
  const autoDue = addDaysIso(billDate, terms);
  const autoMemo = memoFor(picked.map((i) => i.number));
  const total = round2(lines.reduce((t, l) => t + (Number.isFinite(l.amount) ? l.amount : 0), 0));
  const expected = round2(picked.reduce((t, i) => t + computePayable(invoiceGross(i), i.royaltyPct, i.feePct, i.serviceFeePct).payable, 0));
  const off = picked.length > 0 && Math.abs(total - expected) > 0.005;

  /** Keeps edited lines for invoices still picked, adds lines for new ones, drops lines of removed ones. */
  const pickInvoices = (ids: string[]) => {
    setInvoiceIds(ids);
    setLines((prev) => {
      const kept = prev.filter((l) => !l.invoiceId || ids.includes(l.invoiceId));
      const have = new Set(kept.map((l) => l.invoiceId));
      const added = ids.filter((id) => !have.has(id)).flatMap((id) => linesFor(byId.get(id)!));
      return [...kept, ...added];
    });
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
  const addLine = () =>
    setLines((prev) => [...prev, { id: newId(), account: '28000', description: '', amount: 0, billable: false, customerId: picked[0]?.companyId }]);

  const valid = !!billDate && picked.length > 0 && lines.length > 0 && lines.every((l) => l.account && Number.isFinite(l.amount));
  const submit = () =>
    onCreate({
      invoiceIds,
      billDate,
      qbo: {
        termsDays: terms,
        dueDate: dueDate ?? autoDue,
        memo: memo ?? autoMemo,
        ...(location && { location }),
        ...(mailing.trim() && { mailingAddress: mailing.trim() }),
        lines,
      },
    });

  const th = { px: 1, py: 1, fontSize: 12, fontWeight: 600, color: colors.ink600, textAlign: 'left', whiteSpace: 'nowrap', bgcolor: colors.surfaceAlt, borderBottom: `1px solid ${colors.line}` } as const;
  const td = { px: 0.75, py: 0.75, borderBottom: `1px solid ${colors.lineSoft}`, verticalAlign: 'middle' } as const;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 4, pt: 3 }}>
        {/* Title */}
        <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}>
          <Box>
            <Typography component="h2" sx={{ fontSize: 20, fontWeight: 700, lineHeight: '28px', color: colors.ink }}>
              Create a New Bill
            </Typography>
          </Box>
          <Tooltip title="Close">
            <IconButton onClick={onClose} aria-label="Close" size="small" sx={{ width: 32, height: 32, color: colors.ink }}>
              <CloseRounded fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>

        {/* Bill details: already filled in, so they read as a compact summary; click a value to change it. */}
        <Section title="Bill">
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, minmax(0, 1fr))' }, columnGap: 3, rowGap: 2 }}>
            <Summary label="Bill Number" required locked>
              <LockedValue value={billNumber} why="Numbered automatically for this franchise" />
            </Summary>
            <Box sx={{ gridColumn: { sm: 'span 2' }, minWidth: 0 }}>
              <Summary label="Vendor" required locked>
                <LockedValue value={vendorName(franchise)} why="The franchise this bill pays" />
              </Summary>
            </Box>
            <Summary icon={CalendarTodayOutlined} label="Bill Date" required>
              <InlineDate value={billDate} onChange={(v) => v && setBillDate(v)} label="Bill Date" />
            </Summary>
            {/* QuickBooks calls this Terms ("Net 10"); on screen it says when the franchise gets paid. */}
            <Summary icon={HandshakeOutlined} label="Payment due">
              <InlineSelect value={String(terms)} onChange={(v) => setTerms(Number(v))} label="Payment due" options={TERMS_OPTIONS.map((d) => ({ value: String(d), label: payWithinLabel(d) }))} />
            </Summary>
            <Summary
              icon={EventOutlined}
              label="Due Date"
              aside={
                dueDate && dueDate !== autoDue ? (
                  <ButtonBase onClick={() => setDueDate(null)} sx={{ fontSize: 12, color: colors.greenText, fontFamily: 'inherit' }}>
                    Reset
                  </ButtonBase>
                ) : undefined
              }
            >
              <InlineDate value={dueDate ?? autoDue} onChange={(v) => setDueDate(v || null)} label="Due Date" />
            </Summary>
            <Summary icon={PlaceOutlined} label="Location">
              <InlineSelect
                value={location}
                onChange={setLocation}
                label="Location"
                options={[{ value: '', label: 'None' }, ...(franchise.territory ? [{ value: franchise.territory, label: franchise.territory }] : [])]}
              />
            </Summary>
            <Box sx={{ gridColumn: { sm: 'span 2' }, minWidth: 0 }}>
              <Summary icon={MailOutlineRounded} label="Mailing Address">
                <InlineText value={mailing} onChange={setMailing} label="Mailing Address" placeholder="Add address" />
              </Summary>
            </Box>
            <Box sx={{ gridColumn: '1 / -1', minWidth: 0 }}>
              <Summary icon={NotesRounded} label="Memo">
                <InlineText value={memo ?? autoMemo} onChange={(v) => setMemo(v)} label="Memo" placeholder="Add memo" />
              </Summary>
            </Box>
          </Box>
        </Section>

        {/* Invoices */}
        <Section
          title="Invoices"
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
              slotProps={{ chip: { size: 'small' } }}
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

        {/* Line items */}
        <Section
          title="Line Items"
          last
          aside={
            <Button variant="text" size="small" startIcon={<AddRounded />} onClick={addLine} disabled={!picked.length} sx={{ color: colors.greenText, fontWeight: 500, textTransform: 'none' }}>
              Add line
            </Button>
          }
        >
          {lines.length === 0 ? (
            <Box sx={{ py: 3, textAlign: 'center', fontSize: 14, color: colors.ink600, border: `1px dashed ${colors.line}`, borderRadius: '8px' }}>
              Pick invoices above and their lines fill in here.
            </Box>
          ) : (
            <Box sx={{ border: `1px solid ${colors.line}`, borderRadius: '8px', overflowX: 'auto' }}>
              <Box component="table" sx={{ borderCollapse: 'collapse', minWidth: 1260, width: '100%' }}>
                <thead>
                  <tr>
                    <Box component="th" sx={{ ...th, width: 132 }}>
                      Type<Box component="span" sx={{ color: colors.red }}>*</Box>
                    </Box>
                    <Box component="th" sx={{ ...th, width: 250 }}>Category/Account</Box>
                    <Box component="th" sx={{ ...th, width: 170 }}>Product/Service</Box>
                    <Box component="th" sx={{ ...th, width: 80, textAlign: 'right' }}>Quantity</Box>
                    <Box component="th" sx={{ ...th, width: 96, textAlign: 'right' }}>Rate</Box>
                    <Box component="th" sx={{ ...th, width: 210 }}>Description</Box>
                    <Box component="th" sx={{ ...th, width: 110, textAlign: 'right' }}>Amount</Box>
                    <Box component="th" sx={{ ...th, width: 70, textAlign: 'center' }}>Billable</Box>
                    <Box component="th" sx={{ ...th, width: 190 }}>Customer/Project</Box>
                    <Box component="th" sx={{ ...th, width: 44 }} aria-label="Remove" />
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => (
                    <tr key={l.id}>
                      <Box component="td" sx={{ ...td, pl: 1.25, fontSize: 13, color: colors.ink700, whiteSpace: 'nowrap' }}>
                        Category Details
                      </Box>
                      <Box component="td" sx={td}>
                        <TextField select fullWidth value={l.account} onChange={(e) => patch(l.id, { account: e.target.value })} sx={CELL_SX} aria-label="Category/Account">
                          {accounts.map((a) => (
                            <MenuItem key={a.code} value={a.code} sx={{ fontSize: 13 }}>
                              {a.code} {a.name}
                            </MenuItem>
                          ))}
                        </TextField>
                      </Box>
                      <Box component="td" sx={td}>
                        <TextField
                          select
                          fullWidth
                          value={l.productService ?? ''}
                          onChange={(e) => patch(l.id, { productService: e.target.value || undefined })}
                          sx={CELL_SX}
                          slotProps={{ select: { displayEmpty: true } }}
                          aria-label="Product/Service"
                        >
                          <MenuItem value="" sx={{ fontSize: 13, color: colors.ink500 }}>
                            None
                          </MenuItem>
                          {products.map((p) => (
                            <MenuItem key={p} value={p} sx={{ fontSize: 13 }}>
                              {p}
                            </MenuItem>
                          ))}
                        </TextField>
                      </Box>
                      <Box component="td" sx={td}>
                        <TextField
                          type="number"
                          fullWidth
                          value={l.quantity ?? ''}
                          onChange={(e) => patch(l.id, { quantity: e.target.value === '' ? undefined : Number(e.target.value) })}
                          sx={{ ...CELL_SX, '& input': { textAlign: 'right' } }}
                          slotProps={{ htmlInput: { 'aria-label': 'Quantity', min: 0 } }}
                        />
                      </Box>
                      <Box component="td" sx={td}>
                        <TextField
                          type="number"
                          fullWidth
                          value={l.rate ?? ''}
                          onChange={(e) => patch(l.id, { rate: e.target.value === '' ? undefined : Number(e.target.value) })}
                          sx={{ ...CELL_SX, '& input': { textAlign: 'right' } }}
                          slotProps={{ htmlInput: { 'aria-label': 'Rate', step: '0.01' } }}
                        />
                      </Box>
                      <Box component="td" sx={td}>
                        <TextField fullWidth value={l.description} onChange={(e) => patch(l.id, { description: e.target.value })} sx={CELL_SX} slotProps={{ htmlInput: { 'aria-label': 'Description' } }} />
                      </Box>
                      <Box component="td" sx={td}>
                        <TextField
                          type="number"
                          fullWidth
                          value={Number.isFinite(l.amount) ? l.amount : ''}
                          onChange={(e) => patch(l.id, { amount: e.target.value === '' ? Number.NaN : Number(e.target.value) })}
                          sx={{ ...CELL_SX, '& input': { textAlign: 'right', fontVariantNumeric: 'tabular-nums' } }}
                          slotProps={{ htmlInput: { 'aria-label': 'Amount', step: '0.01' } }}
                        />
                      </Box>
                      <Box component="td" sx={{ ...td, textAlign: 'center' }}>
                        <Checkbox
                          size="small"
                          checked={!!l.billable}
                          onChange={(e) => patch(l.id, { billable: e.target.checked })}
                          slotProps={{ input: { 'aria-label': 'Billable' } }}
                          sx={{ '&.Mui-checked': { color: colors.green } }}
                        />
                      </Box>
                      <Box component="td" sx={td}>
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
                      <Box component="td" sx={{ ...td, textAlign: 'center' }}>
                        <Tooltip title="Remove line">
                          <IconButton size="small" aria-label="Remove line" onClick={() => setLines((prev) => prev.filter((x) => x.id !== l.id))} sx={{ color: colors.ink600, '&:hover': { color: colors.red, bgcolor: colors.redSoft } }}>
                            <DeleteOutlineRounded fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    </tr>
                  ))}
                </tbody>
              </Box>
            </Box>
          )}
        </Section>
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
          Create Bill
        </Button>
      </Box>
    </Box>
  );
}
