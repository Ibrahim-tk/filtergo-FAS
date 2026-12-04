import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import type { PresetLine } from '../../types/fas';
import type { QboAccount } from '../../utils/qboBill';
import { presetId } from '../../utils/preset';
import { colors } from '../../theme/tokens';
import { StatusChip } from '../ui/StatusChip';
import { formatMoney } from '../../utils/payable';
import { FORM_FIELD_SX } from './formField';
import { AccountSelect } from './AccountSelect';

const th = { py: 1.25, px: 1, fontSize: 13, fontWeight: 400, color: colors.ink, textAlign: 'left', borderBottom: `1px solid ${colors.line}`, whiteSpace: 'nowrap' } as const;
const td = { py: 0.5, px: 1, fontSize: 13, lineHeight: '20px', color: colors.ink600, verticalAlign: 'middle' } as const;
const num = { textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' } as const;
/** The invoice row's padding, and the column line after Invoice (as in the bill panel's layout B). */
const head = { pt: 1.5, pb: 0.5 } as const;
const rule = { borderRight: `1px solid ${colors.line}` } as const;
const afterRule = { pl: 2 } as const;
/** The example invoice the Amount column is worked out for. */
const EXAMPLE = 100;
// `+ 0` turns −0 (a 0% credit line) into 0, so it reads $0.00.
const signedMoney = (v: number) => (v < 0 ? `−${formatMoney(Math.abs(v))}` : formatMoney(v + 0));
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Lines are bordered white fields, like the bill schedule's, so they read as editable at a glance: the account
 * keeps its chevron showing, hover darkens the border and focus turns it green.
 */
const FIELD_SX = {
  ...FORM_FIELD_SX,
  '& .MuiOutlinedInput-root': { ...FORM_FIELD_SX['& .MuiOutlinedInput-root'], height: 36, fontSize: 13 },
  '& .MuiOutlinedInput-input': { py: 0, px: 1.25 },
} as const;
const ACCOUNT_SX = {
  ...FIELD_SX,
  '& .MuiAutocomplete-inputRoot.MuiOutlinedInput-root': { py: 0, pl: 1.25, pr: '32px !important' },
  '& .MuiAutocomplete-input.MuiOutlinedInput-input': { p: '0 !important', cursor: 'pointer', fontVariantNumeric: 'tabular-nums' },
  '& .MuiAutocomplete-popupIndicator': { color: colors.ink500 },
} as const;

/** Each line's amount on the example invoice, from the rates (credit lines are negative). */
function exampleAmount(kind: PresetLine['kind'], rates: PresetRates) {
  const royalty = (EXAMPLE * rates.royaltyPct) / 100;
  const territory = (EXAMPLE * rates.feePct) / 100;
  const service = (EXAMPLE * rates.servicePct) / 100;
  switch (kind) {
    case 'payment':
      return round2(EXAMPLE - royalty - territory - service);
    case 'retained':
      return round2(royalty + territory + service);
    case 'royaltyIncome':
      return -round2(royalty + service);
    case 'territoryNote':
      return -round2(territory);
    default:
      return null;
  }
}

export type PresetRates = { royaltyPct: number; feePct: number; servicePct: number };

/**
 * Line items preset, laid out like the bill panel's layout B: # | Invoice | Account | Description | Amount, with the
 * INV_XXXXXX row standing for each invoice and its lines below. Amounts are worked out for a $100.00 invoice at
 * the given rates. Lines are added (+ on the invoice row) or removed (bin on hover). Used for the global
 * default and for each franchise.
 */
export function LineItemsPreset({
  lines,
  onChange,
  accounts,
  onReset,
  description,
  rates,
  disabled,
  sx,
}: {
  lines: PresetLine[];
  onChange: (lines: PresetLine[]) => void;
  accounts: QboAccount[];
  /** "Reset to default": a franchise goes back to the global preset. The global preset has no default above it, so it leaves this out. */
  onReset?: () => void;
  description: string;
  rates: PresetRates;
  disabled?: boolean;
  sx?: object;
}) {
  const update = (id: string, patch: Partial<PresetLine>) => onChange(lines.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const remove = (id: string) => onChange(lines.filter((l) => l.id !== id));
  const addLine = () => onChange([...lines, { id: presetId(), kind: 'custom', description: '', account: '28000' }]);

  return (
    <Box sx={sx}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography component="h3" sx={{ fontSize: 16, fontWeight: 700, lineHeight: '24px', color: colors.ink }}>
            Line items preset
          </Typography>
          <StatusChip tone="neutral" label={lines.length} />
        </Box>
        {!disabled && onReset && (
          <Button variant="text" onClick={onReset} sx={{ height: 32, px: 1.25, fontSize: 13, fontWeight: 500, textTransform: 'none', color: colors.ink700 }}>
            Reset to default
          </Button>
        )}
      </Box>
      <Typography sx={{ mt: 0.25, fontSize: 13, color: colors.ink600 }}>{description}</Typography>
      <Box component="table" sx={{ mt: 1.5, width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
        <thead>
          <tr>
            <Box component="th" sx={{ ...th, width: 36 }}>#</Box>
            <Box component="th" sx={{ ...th, ...rule, width: 120 }}>Invoice</Box>
            <Box component="th" sx={{ ...th, ...afterRule, width: '34%' }}>Account</Box>
            <Box component="th" sx={th}>Description</Box>
            <Box component="th" sx={{ ...th, ...num, width: 96 }}>Amount</Box>
            <Box component="th" sx={{ ...th, width: 40 }} aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {/* The invoice row: INV_XXXXXX stands for each invoice on the bill, shown on an example $100.00 invoice. */}
          <tr>
            <Box component="td" sx={{ ...td, ...head }}>1</Box>
            <Box component="td" sx={{ ...td, ...head, ...rule }}>
              <Tooltip title="Stands for each invoice on the bill" placement="top-start">
                <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', height: 24, px: 1.25, borderRadius: '12px', bgcolor: colors.surface, color: colors.gray900, fontSize: 13, fontWeight: 500 }}>
                  INV_XXXXXX
                </Box>
              </Tooltip>
            </Box>
            <Box component="td" sx={{ ...td, ...head, ...afterRule }} />
            <Box component="td" sx={{ ...td, ...head }} />
            <Box component="td" sx={{ ...td, ...head, ...num, fontWeight: 600, color: colors.ink }}>
              <Tooltip title="Example invoice amount">
                <span>{formatMoney(EXAMPLE)}</span>
              </Tooltip>
            </Box>
            <Box component="td" sx={{ ...td, ...head, textAlign: 'right' }}>
              {!disabled && (
                <Tooltip title="Add a line">
                  <IconButton size="small" aria-label="Add a line" onClick={addLine} sx={{ width: 28, height: 28, color: colors.ink600, '&:hover': { color: colors.greenText, bgcolor: colors.greenTextSoft } }}>
                    <AddRounded sx={{ fontSize: 18 }} />
                  </IconButton>
                </Tooltip>
              )}
            </Box>
          </tr>
          {lines.map((l, i) => {
            const end = i === lines.length - 1;
            const b = end ? `1px solid ${colors.line}` : 'none';
            const pad = { pb: end ? 1.5 : 0.5 };
            const amount = exampleAmount(l.kind, rates);
            return (
              <Box
                component="tr"
                key={l.id}
                sx={{ '& .row-delete': { opacity: 0, transition: 'opacity 120ms ease' }, '&:hover .row-delete, & .row-delete:focus-visible': { opacity: 1 } }}
              >
                <Box component="td" sx={{ ...td, ...pad, borderBottom: b }} />
                <Box component="td" sx={{ ...td, ...pad, ...rule, borderBottom: b }} />
                <Box component="td" sx={{ ...td, ...pad, ...afterRule, borderBottom: b }}>
                  <AccountSelect
                    value={l.account}
                    onChange={(account) => update(l.id, { account })}
                    options={accounts}
                    disabled={disabled}
                    ariaLabel={`Account for ${l.description || 'this line'}`}
                    sx={ACCOUNT_SX}
                  />
                </Box>
                <Box component="td" sx={{ ...td, ...pad, borderBottom: b }}>
                  <TextField
                    fullWidth
                    size="small"
                    placeholder="Description"
                    value={l.description}
                    disabled={disabled}
                    onChange={(e) => update(l.id, { description: e.target.value })}
                    slotProps={{ htmlInput: { 'aria-label': 'Description' } }}
                    sx={FIELD_SX}
                  />
                </Box>
                <Box component="td" sx={{ ...td, ...pad, ...num, borderBottom: b, color: colors.ink800 }}>
                  {amount === null ? (
                    <Tooltip title="Custom lines are entered on each bill">
                      <span>—</span>
                    </Tooltip>
                  ) : (
                    signedMoney(amount)
                  )}
                </Box>
                <Box component="td" sx={{ ...td, ...pad, borderBottom: b, textAlign: 'right' }}>
                  {!disabled && (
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
                  )}
                </Box>
              </Box>
            );
          })}
        </tbody>
      </Box>
      <Typography sx={{ mt: 1, fontSize: 12, color: colors.ink600 }}>Amounts show an example {formatMoney(EXAMPLE)} invoice at the rates above.</Typography>
    </Box>
  );
}
