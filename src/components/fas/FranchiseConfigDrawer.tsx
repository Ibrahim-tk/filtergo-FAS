import { useState, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import AddRounded from '@mui/icons-material/AddRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import type { FeeOverride, Franchise, PresetLine, RateType } from '../../types/fas';
import { useFas } from '../../state/fasStore';
import { TERMS_OPTIONS, accountOptions, termsDays, termsLabelFor, vendorName } from '../../utils/qboBill';
import { colors } from '../../theme/tokens';
import { StatusChip } from '../ui/StatusChip';
import { INLINE_EDIT_SX } from './inlineEdit';
import { AccountSelect } from './AccountSelect';

export type OverrideDraft = Omit<FeeOverride, 'id'> & { id?: string; /** Payment terms in days. */ termsDays?: number };

let presetSeq = 0;
const presetId = () => `pl-${Date.now().toString(36)}-${(presetSeq += 1)}`;

/** Every line a bill can carry for one invoice; Territory note stays in the set at 0% so it's ready when a rate is set. */
function standardPreset(f?: Pick<Franchise, 'id' | 'name'>): PresetLine[] {
  const [clearing, royalties, note] = f ? accountOptions(f) : [{ code: '28000' }, { code: '450200' }, { code: '170012' }];
  return [
    { id: presetId(), kind: 'payment', description: 'Payment to franchise', account: clearing.code },
    { id: presetId(), kind: 'retained', description: 'Royalty & territory collected', account: clearing.code },
    { id: presetId(), kind: 'royaltyIncome', description: 'Royalty income', account: royalties.code },
    { id: presetId(), kind: 'territoryNote', description: 'Territory note', account: note.code },
  ];
}

/**
 * Franchise configuration (Settings), as a modal built from the bill panel's parts:
 * - Details: view B's grey statement card, read-only (vendor, location, customers; references on the right).
 * - Rates: Royalty and Territory in their own container.
 * - Line items preset: the bill panel's numbered line table where each line's account is chosen, lines added (+)
 *   or removed, using Edit bill's grey-fill fields. Amounts are shown per $100 invoiced.
 */
export function FranchiseConfigDrawer({
  draft,
  onChange,
  onClose,
  onSave,
  franchises,
}: {
  draft: OverrideDraft | null;
  onChange: (d: OverrideDraft) => void;
  onClose: () => void;
  onSave: (d: OverrideDraft) => void;
  franchises: Franchise[];
}) {
  return (
    <Dialog
      open={!!draft}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      slotProps={{ paper: { sx: { borderRadius: '12px', maxHeight: 'calc(100% - 64px)', display: 'flex', flexDirection: 'column' } } }}
    >
      {draft && (
        <ConfigForm
          draft={draft}
          onChange={onChange}
          onClose={onClose}
          onSave={onSave}
          franchises={franchises}
        />
      )}
    </Dialog>
  );
}

function ConfigForm({
  draft,
  onChange,
  onClose,
  onSave,
  franchises,
}: {
  draft: OverrideDraft;
  onChange: (d: OverrideDraft) => void;
  onClose: () => void;
  onSave: (d: OverrideDraft) => void;
  franchises: Franchise[];
}) {
  const { companies } = useFas();
  const f = franchises.find((x) => x.id === draft.franchiseId);
  const customers = companies.filter((c) => c.franchiseId === draft.franchiseId);
  const royalty = draft.royaltyPct;
  const territory = draft.feePct;

  // The preset is edited locally and handed back with the draft on save.
  const [lines, setLines] = useState<PresetLine[]>(() => draft.presetLines?.map((l) => ({ ...l })) ?? standardPreset(f));
  const update = (id: string, patch: Partial<PresetLine>) => setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const remove = (id: string) => setLines((ls) => ls.filter((l) => l.id !== id));
  const addLine = () => {
    const id = presetId();
    setLines((ls) => [...ls, { id, kind: 'custom', description: '', account: '28000' }]);
  };
  const service = draft.serviceFeePct ?? 0;
  // Royalty and Service are percentages and together can't pass 100%; Territory is a flat amount, capped per invoice.
  const tooHigh = royalty + service > 100;

  const caps = { fontSize: 12, fontWeight: 500, color: colors.ink600, lineHeight: '16px' } as const;
  const ref = (label: string, value: ReactNode) => (
    <Box sx={{ display: 'contents' }}>
      <Typography sx={{ fontSize: 12, color: colors.ink600, lineHeight: '32px' }}>{label}</Typography>
      <Typography component="div" sx={{ fontSize: 13, fontWeight: 500, color: colors.ink, lineHeight: '20px', minHeight: 32, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 0.75, fontVariantNumeric: 'tabular-nums' }}>
        {value}
      </Typography>
    </Box>
  );
  const th = { py: 1.25, px: 1, fontSize: 13, fontWeight: 400, color: colors.ink, textAlign: 'left', borderBottom: `1px solid ${colors.line}`, whiteSpace: 'nowrap' } as const;
  const td = { py: 0.75, px: 1, fontSize: 13, lineHeight: '20px', color: colors.ink800, verticalAlign: 'middle' } as const;
  const terms = draft.termsDays ?? termsDays(f);
  /** Label over control, like the Create bill fields. */
  const field = (label: string, control: ReactNode) => (
    <Box sx={{ minWidth: 0 }}>
      <Typography sx={{ fontSize: 14, fontWeight: 500, lineHeight: '20px', color: colors.ink600, mb: 0.75 }}>{label}</Typography>
      {control}
    </Box>
  );
  /** A plain number field with the browser's up/down arrows; the unit is in the label. */
  const numberField = (value: number, onValue: (n: number) => void, label: string, type: RateType) => (
    <TextField
      fullWidth
      size="small"
      type="number"
      placeholder="E.g., 10"
      value={value}
      onChange={(e) => onValue(clampRate(Number(e.target.value), type))}
      slotProps={{ htmlInput: { min: 0, max: type === 'percent' ? 100 : 999999.99, step: 'any', 'aria-label': label } }}
      sx={FORM_FIELD_SX}
    />
  );

  return (
    <>
      {/* Header, ruled edge to edge like the bill panel. */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, px: 3, py: 2, borderBottom: `1px solid ${colors.line}`, flexShrink: 0 }}>
        <Typography component="h2" sx={{ fontSize: 20, fontWeight: 700, lineHeight: '28px', color: colors.ink }}>
          {f?.name ?? 'Franchise'}
        </Typography>
        <Tooltip title="Close">
          <IconButton onClick={onClose} aria-label="Close" size="small" sx={{ width: 32, height: 32, color: colors.ink700 }}>
            <CloseRounded fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>

      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 3, py: 3 }}>
        {/* Details: view B's statement layout, read-only, on the page background (no container). */}
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 250px', columnGap: 4 }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={caps}>Vendor</Typography>
            <Typography sx={{ mt: 0.75, fontSize: 17, fontWeight: 700, lineHeight: '24px', letterSpacing: '-0.01em', color: colors.ink, overflowWrap: 'anywhere' }}>
              {f ? vendorName(f) : '—'}
            </Typography>
            <Typography sx={{ mt: 0.25, fontSize: 13, color: colors.ink600, display: 'flex', alignItems: 'center', gap: 0.75 }}>
              <Box component="span" role="img" aria-label="United States" sx={{ fontSize: 14, lineHeight: 1 }}>
                🇺🇸
              </Box>
              {f?.territory || '—'}
            </Typography>
            <Typography sx={{ ...caps, mt: 2.5 }}>Customers</Typography>
            <Box sx={{ mt: 0.75, display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
              {/* Standard grey tags: the first two customers, then +N for the rest (listed on hover). */}
              {customers.slice(0, 2).map((c) => (
                <StatusChip key={c.id} tone="neutral" label={c.name} />
              ))}
              {customers.length > 2 && (
                <Tooltip title={customers.slice(2).map((c) => c.name).join(', ')}>
                  <span>
                    <StatusChip tone="neutral" label={`+${customers.length - 2}`} />
                  </span>
                </Tooltip>
              )}
              {!customers.length && <Typography sx={{ fontSize: 13, color: colors.ink600 }}>None yet</Typography>}
            </Box>
          </Box>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'auto auto', columnGap: 2, alignContent: 'start' }}>
            {ref('Franchise', f?.name ?? '—')}
            {ref('Location', f?.territory || '—')}
            {ref('Payment terms', termsLabelFor(terms))}
            {ref('Customers', customers.length)}
          </Box>
        </Box>

        {/* Billing terms: a grey container of labelled white fields, like Create bill's details. */}
        <Box sx={{ mt: 3, bgcolor: colors.surface, borderRadius: '12px', px: 2.5, pt: 2.25, pb: 2.5 }}>
          <Typography component="h3" sx={{ fontSize: 16, fontWeight: 700, lineHeight: '24px', color: colors.ink }}>
            Billing terms
          </Typography>
          <Typography sx={{ mt: 0.25, fontSize: 13, color: colors.ink600 }}>
            Applied to every new bill for this franchise.
          </Typography>
          {/* Two rows of two: the rates, then service and payment terms. */}
          <Box sx={{ mt: 2, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, columnGap: 2, rowGap: 2 }}>
            {/* Royalty and Service are percentages of the invoice; Territory is a flat dollar amount per invoice. */}
            {field('Royalty (%)', numberField(royalty, (royaltyPct) => onChange({ ...draft, royaltyPct, royaltyType: 'percent' }), 'Royalty percent', 'percent'))}
            {field('Territory ($)', numberField(territory, (feePct) => onChange({ ...draft, feePct, feeType: 'amount' }), 'Territory amount', 'amount'))}
            {field('Service (%)', numberField(service, (serviceFeePct) => onChange({ ...draft, serviceFeePct, serviceType: 'percent' }), 'Service percent', 'percent'))}
            {field(
              'Payment terms',
              <TextField
                select
                fullWidth
                size="small"
                value={String(terms)}
                onChange={(e) => onChange({ ...draft, termsDays: Number(e.target.value) })}
                slotProps={{ select: { SelectDisplayProps: { 'aria-label': 'Payment terms' } } }}
                sx={FORM_FIELD_SX}
              >
                {TERMS_OPTIONS.map((d) => (
                  <MenuItem key={d} value={String(d)} sx={{ fontSize: 13 }}>
                    {termsLabelFor(d)}
                  </MenuItem>
                ))}
              </TextField>,
            )}
          </Box>
          {tooHigh && <Typography sx={{ mt: 1, fontSize: 12, color: colors.red }}>The royalty and service percentages together cannot exceed 100%.</Typography>}
        </Box>

        {/* Line items preset: the bill panel's line table; each line's description and account are set here. */}
        <Box sx={{ mt: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography component="h3" sx={{ fontSize: 16, fontWeight: 700, lineHeight: '24px', color: colors.ink }}>
              Line items preset
            </Typography>
            <StatusChip tone="neutral" label={lines.length} />
          </Box>
          <Button
            variant="text"
            onClick={() => setLines(standardPreset(f))}
            sx={{ height: 32, px: 1.25, fontSize: 13, fontWeight: 500, textTransform: 'none', color: colors.ink700 }}
          >
            Reset to default
          </Button>
        </Box>
        <Typography sx={{ mt: 0.25, fontSize: 13, color: colors.ink600 }}>
          The lines added for each invoice on this franchise's bills, and the account each line posts to.
        </Typography>
        <Box component="table" sx={{ mt: 1.5, width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <Box component="th" sx={{ ...th, width: 28, borderBottom: 'none' }}>#</Box>
              <Box component="th" sx={{ ...th, width: '45%' }}>Description</Box>
              <Box component="th" sx={th}>Account</Box>
              <Box component="th" sx={{ ...th, width: 40 }} aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            <tr>
              <Box component="td" sx={{ ...td, color: colors.ink600, borderBottom: 'none', pt: 1.5, verticalAlign: 'top' }}>1.</Box>
              <Box component="td" colSpan={2} sx={{ ...td, borderBottom: 'none', pt: 1.25 }}>
                <Tooltip title="Stands for each invoice on the bill">
                  <span>
                    <StatusChip tone="neutral" label="INV_XXXXXX" />
                  </span>
                </Tooltip>
              </Box>
              <Box component="td" sx={{ ...td, borderBottom: 'none', pt: 1.25, textAlign: 'right' }}>
                <Tooltip title="Add a line">
                  <IconButton size="small" aria-label="Add a line" onClick={addLine} sx={{ width: 28, height: 28, color: colors.ink600, '&:hover': { color: colors.greenText, bgcolor: colors.greenTextSoft } }}>
                    <AddRounded sx={{ fontSize: 18 }} />
                  </IconButton>
                </Tooltip>
              </Box>
            </tr>
            {lines.map((l) => (
              <Box
                component="tr"
                key={l.id}
                sx={{ '& .row-delete': { opacity: 0, transition: 'opacity 120ms ease' }, '&:hover .row-delete, & .row-delete:focus-visible': { opacity: 1 } }}
              >
                <Box component="td" sx={td} />
                <Box component="td" sx={td}>
                  <TextField
                    fullWidth
                    size="small"
                    placeholder="Description"
                    value={l.description}
                    onChange={(e) => update(l.id, { description: e.target.value })}
                    slotProps={{ htmlInput: { 'aria-label': 'Description' }, input: { endAdornment: <EditOutlined className="hover-cue" aria-hidden /> } }}
                    sx={{ ...INLINE_EDIT_SX, ml: -1 }}
                  />
                </Box>
                <Box component="td" sx={td}>
                  <AccountSelect
                    value={l.account}
                    onChange={(account) => update(l.id, { account })}
                    options={f ? accountOptions(f) : []}
                    ariaLabel={`Account for ${l.description || 'this line'}`}
                    sx={INLINE_EDIT_SX}
                  />
                </Box>
                <Box component="td" sx={{ ...td, textAlign: 'right' }}>
                  <Tooltip title="Remove line">
                    <IconButton
                      className="row-delete"
                      size="small"
                      aria-label={`Remove ${l.description || 'this line'}`}
                      onClick={() => remove(l.id)}
                      sx={{ width: 28, height: 28, color: colors.ink600, '&:hover': { color: colors.red, bgcolor: colors.redSoft } }}
                    >
                      <DeleteOutlineRounded sx={{ fontSize: 18 }} />
                    </IconButton>
                  </Tooltip>
                </Box>
              </Box>
            ))}
          </tbody>
        </Box>
      </Box>

      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5, px: 3, py: 2, borderTop: `1px solid ${colors.line}`, flexShrink: 0 }}>
        <Button
          variant="outlined"
          onClick={onClose}
          sx={{ height: 38, px: 1.75, borderRadius: '8px', borderColor: colors.line, color: colors.ink800, bgcolor: colors.paper, fontSize: 14, fontWeight: 500, textTransform: 'none', '&:hover': { borderColor: colors.line, bgcolor: colors.surface } }}
        >
          Cancel
        </Button>
        <Button
          variant="contained"
          disabled={!draft.franchiseId || tooHigh}
          onClick={() => onSave({ ...draft, royaltyType: 'percent', serviceType: 'percent', feeType: 'amount', presetLines: lines })}
          sx={{ height: 38, px: 1.75, borderRadius: '8px', fontSize: 14, fontWeight: 500, textTransform: 'none', boxShadow: 'none' }}
        >
          Save changes
        </Button>
      </Box>
    </>
  );
}


/** Create bill's 44px white field with a 1px border (used inside the grey Billing terms container). */
const FORM_FIELD_SX = {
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
  '& .MuiOutlinedInput-input::placeholder': { color: colors.ink500, opacity: 1 },
} as const;

/** Two decimals; a percentage stays within 0-100, an amount within 0-999,999.99. */
function clampRate(n: number, type: RateType) {
  if (Number.isNaN(n)) return 0;
  return Math.min(type === 'percent' ? 100 : 999999.99, Math.max(0, Math.round(n * 100) / 100));
}
