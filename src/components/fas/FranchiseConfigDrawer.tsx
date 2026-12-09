import { useEffect, useState, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import CloseRounded from '@mui/icons-material/CloseRounded';
import type { FeeOverride, Franchise, PresetLine, RateType } from '../../types/fas';
import { useFas } from '../../state/fasStore';
import { TERMS_OPTIONS, accountOptions, billDueDays, billDueLabelFor, franchiseVendor, vendorLabel, vendorOptions } from '../../utils/qboBill';
import { colors, transition } from '../../theme/tokens';
import { SegmentPill } from '../ui/SegmentPill';
import { StatusChip } from '../ui/StatusChip';
import { LineItemsPreset } from './LineItemsPreset';
import { BillScheduleCard } from './BillScheduleCard';
import { FORM_FIELD_SX, READONLY_FIELD_SX, franchiseShare } from './formField';
import { copyPreset } from '../../utils/preset';
import { LATENCY, useBusy } from '../../utils/simulate';
import { ConfirmDialog } from './ConfirmDialog';

export type OverrideDraft = Omit<FeeOverride, 'id'> & {
  id?: string;
  /** Payout terms: days after the bill date. */
  billDueDays?: number;
  /** Code of the QuickBooks vendor its bills are made out to (FG-00012). */
  vendorCode?: string;
};

/**
 * Franchise configuration (Settings), as a modal built from the bill panel's parts:
 * - Details: view B's grey statement card, read-only (vendor, location, customers; references on the right).
 * - Billing terms: vendor, Royalty, Territory, Franchise (the rest of 100%, read-only) and bill due date, then the
 *   bill items (each line's Category/Account and description) in the same grey container.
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
  // Closing with unsaved changes (✕, Cancel, Esc or the backdrop) asks first.
  const [dirty, setDirty] = useState(false);
  const [askDiscard, setAskDiscard] = useState(false);
  const requestClose = () => (dirty ? setAskDiscard(true) : onClose());
  return (
    <>
    <Dialog
      open={!!draft}
      onClose={requestClose}
      maxWidth="md"
      fullWidth
      slotProps={{ paper: { sx: { borderRadius: '12px', maxHeight: 'calc(100% - 64px)', display: 'flex', flexDirection: 'column' } } }}
    >
      {draft && (
        <ConfigForm
          draft={draft}
          onChange={onChange}
          onClose={requestClose}
          onSave={onSave}
          franchises={franchises}
          onDirtyChange={setDirty}
        />
      )}
    </Dialog>
    <ConfirmDialog
      open={askDiscard}
      title="Discard changes?"
      confirmLabel="Discard"
      cancelLabel="Keep editing"
      destructive
      onClose={() => setAskDiscard(false)}
      onConfirm={() => {
        setDirty(false);
        onClose();
      }}
    />
    </>
  );
}

function ConfigForm({
  draft,
  onChange,
  onClose,
  onSave,
  franchises,
  onDirtyChange,
}: {
  draft: OverrideDraft;
  onDirtyChange: (dirty: boolean) => void;
  onChange: (d: OverrideDraft) => void;
  onClose: () => void;
  onSave: (d: OverrideDraft) => void;
  franchises: Franchise[];
}) {
  const { companies, defaultPresetLines, billSchedule, lastScheduledRun, franchiseRuns, runScheduledBills } = useFas();
  const { busy, run } = useBusy();
  const f = franchises.find((x) => x.id === draft.franchiseId);
  const customers = companies.filter((c) => c.franchiseId === draft.franchiseId);
  const royalty = draft.royaltyPct;
  const territory = draft.feePct;

  // The preset is edited locally and handed back with the draft on save.
  // A franchise without its own preset starts from the global one.
  const [lines, setLines] = useState<PresetLine[]>(() => draft.presetLines?.map((l) => ({ ...l })) ?? copyPreset(defaultPresetLines));
  // Unsaved changes: the draft or its bill items differ from when the modal opened.
  const [opened] = useState(() => JSON.stringify({ draft, lines }));
  const dirty = JSON.stringify({ draft, lines }) !== opened;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  /** The franchise's own schedule, or undefined while it follows the global one. */
  const ownSchedule = draft.billSchedule;
  const ownRun = draft.franchiseId ? franchiseRuns[draft.franchiseId] : undefined;
  // Following the global schedule, the latest run that billed this franchise is the global one or its own Run now.
  const latestRun = [lastScheduledRun, ownRun].filter((r): r is NonNullable<typeof r> => !!r).sort((a, b) => a.at.localeCompare(b.at)).pop() ?? null;
  // Royalty and Territory are percentages of the invoice; the franchise keeps the rest, so they can't pass 100%.
  const tooHigh = royalty + territory > 100;

  const caps = { fontSize: 12, fontWeight: 500, color: colors.ink600, lineHeight: '16px' } as const;
  const ref = (label: string, value: ReactNode) => (
    <Box sx={{ display: 'contents' }}>
      <Typography sx={{ fontSize: 12, color: colors.ink600, lineHeight: '32px' }}>{label}</Typography>
      <Typography component="div" sx={{ fontSize: 13, fontWeight: 500, color: colors.ink, lineHeight: '20px', minHeight: 32, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 0.75, fontVariantNumeric: 'tabular-nums' }}>
        {value}
      </Typography>
    </Box>
  );
  const dueDays = draft.billDueDays ?? billDueDays(f);
  // One owner can hold several franchises: each is billed on its own, every bill made out to the chosen vendor.
  const vendors = vendorOptions(franchises);
  const vendorCode = draft.vendorCode ?? (f ? franchiseVendor(f).code : '');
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
        {/* Details: view B's statement layout, the vendor picker, the rest read-only, on the page background (no container). */}
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 250px', columnGap: 4 }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={caps}>Vendor (Franchise)</Typography>
            {/* The vendor is chosen here: one owner can hold several franchises, each billed on its own. */}
            <Box sx={{ mt: 0.75 }}>
              <TextField
                select
                fullWidth
                size="small"
                value={vendorCode}
                onChange={(e) => onChange({ ...draft, vendorCode: e.target.value })}
                slotProps={{ select: { SelectDisplayProps: { 'aria-label': 'Vendor' }, renderValue: (code) => { const v = vendors.find((x) => x.code === code); return v ? vendorLabel(v) : String(code); }, MenuProps: { slotProps: { paper: { sx: { maxHeight: 320 } } } } } }}
                sx={FORM_FIELD_SX}
              >
                {vendors.map((v) => (
                  <MenuItem key={v.code} value={v.code} sx={{ fontSize: 13, gap: 1 }}>
                    <Box component="span" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', minWidth: 72 }}>{v.code}</Box>
                    <Box component="span" sx={{ color: colors.ink700 }}>{v.name ?? ''}</Box>
                  </MenuItem>
                ))}
              </TextField>
            </Box>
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
            {ref('Payout terms', billDueLabelFor(dueDays))}
            {ref('Customers', customers.length)}
          </Box>
        </Box>

        {/* Billing terms: a grey container of labelled white fields, like Create bill's details. */}
        <Box sx={{ mt: 3, bgcolor: colors.surface, borderRadius: '12px', px: 2.5, pt: 2.25, pb: 2.5 }}>
          <Typography component="h3" sx={{ fontSize: 16, fontWeight: 700, lineHeight: '24px', color: colors.ink }}>
            Billing terms
          </Typography>
          <Typography sx={{ mt: 0.25, fontSize: 13, color: colors.ink600 }}>
            Overrides the global billing terms for all new bills for this franchise.
          </Typography>
          {/* Two rows of two: the rates, then the franchise share (the rest of 100%, worked out) and bill due date. */}
          <Box sx={{ mt: 2, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, columnGap: 2, rowGap: 2 }}>
            {field('Royalty (%)', numberField(royalty, (royaltyPct) => onChange({ ...draft, royaltyPct, royaltyType: 'percent' }), 'Royalty percent', 'percent'))}
            {field('Territory (%)', numberField(territory, (feePct) => onChange({ ...draft, feePct, feeType: 'percent' }), 'Territory percent', 'percent'))}
            {field(
              'Franchise (%)',
              <Tooltip title="100% minus royalty and territory" placement="top-start">
                <TextField
                  fullWidth
                  size="small"
                  value={franchiseShare(royalty, territory)}
                  slotProps={{ htmlInput: { readOnly: true, tabIndex: -1, 'aria-label': 'Franchise percent, worked out from royalty and territory' } }}
                  sx={READONLY_FIELD_SX}
                />
              </Tooltip>,
            )}
            {field(
              'Payout terms',
              <TextField
                select
                fullWidth
                size="small"
                value={String(dueDays)}
                onChange={(e) => onChange({ ...draft, billDueDays: Number(e.target.value) })}
                slotProps={{ select: { SelectDisplayProps: { 'aria-label': 'Payout terms' } } }}
                sx={FORM_FIELD_SX}
              >
                {TERMS_OPTIONS.map((d) => (
                  <MenuItem key={d} value={String(d)} sx={{ fontSize: 13 }}>
                    {billDueLabelFor(d)}
                  </MenuItem>
                ))}
              </TextField>,
            )}
          </Box>
          {tooHigh && <Typography sx={{ mt: 1, fontSize: 12, color: colors.red }}>The royalty and territory percentages together cannot exceed 100%.</Typography>}
          {/* Bill items: start from the global ones; Reset to default goes back to them. */}
          <LineItemsPreset lines={lines} onChange={setLines} accounts={f ? accountOptions(f) : []} onReset={() => setLines(copyPreset(defaultPresetLines))} />
        </Box>

        {/* Bill schedule: follows the global schedule until Custom is chosen; Custom starts from a copy of it. */}
        <BillScheduleCard
          value={ownSchedule ?? billSchedule}
          onChange={(next) => onChange({ ...draft, billSchedule: next })}
          inherited={ownSchedule ? undefined : 'Follows the global bill schedule'}
          description="Choose Custom to override the global bill schedule."
          lastRun={ownSchedule ? (ownRun ?? null) : latestRun}
          nextAfter={ownSchedule ? (ownRun?.at ?? null) : (lastScheduledRun?.at ?? null)}
          onRunNow={() => draft.franchiseId && runScheduledBills(draft.franchiseId)}
          headerAction={
            <Box role="radiogroup" aria-label="Bill schedule source" sx={{ position: 'relative', display: 'flex', alignItems: 'center', height: 32, p: '2px', gap: '2px', borderRadius: '8px', border: `1px solid ${colors.line}`, bgcolor: colors.paper }}>
              <SegmentPill color={colors.green} />
              {(
                [
                  ['global', 'Global'],
                  ['custom', 'Custom'],
                ] as const
              ).map(([v, label]) => {
                const on = (v === 'custom') === !!ownSchedule;
                return (
                  <ButtonBase
                    key={v}
                    role="radio"
                    aria-checked={on}
                    onClick={() => onChange({ ...draft, billSchedule: v === 'custom' ? (ownSchedule ?? { ...billSchedule, weekdays: [...billSchedule.weekdays] }) : undefined })}
                    sx={{
                      height: 26,
                      px: 1.5,
                      borderRadius: '6px',
                      fontSize: 13,
                      fontWeight: 500,
                      fontFamily: 'inherit',
                      position: 'relative',
                      zIndex: 1,
                      color: on ? colors.paper : colors.ink700,
                      bgcolor: 'transparent',
                      transition: transition(['background-color', 'color']),
                      '&:hover': { color: on ? colors.paper : colors.ink, bgcolor: on ? 'transparent' : colors.surface },
                      '&:focus-visible': { outline: `2px solid ${colors.green}`, outlineOffset: 1 },
                    }}
                  >
                    {label}
                  </ButtonBase>
                );
              })}
            </Box>
          }
        />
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
          loading={busy === 'save'}
          onClick={() => run('save', LATENCY.save, () => onSave({ ...draft, serviceFeePct: 0, royaltyType: 'percent', serviceType: 'percent', feeType: 'percent', presetLines: lines }))}
          sx={{ height: 38, px: 1.75, borderRadius: '8px', fontSize: 14, fontWeight: 500, textTransform: 'none', boxShadow: 'none' }}
        >
          Save changes
        </Button>
      </Box>
    </>
  );
}



/** Two decimals; a percentage stays within 0-100, an amount within 0-999,999.99. */
function clampRate(n: number, type: RateType) {
  if (Number.isNaN(n)) return 0;
  return Math.min(type === 'percent' ? 100 : 999999.99, Math.max(0, Math.round(n * 100) / 100));
}
