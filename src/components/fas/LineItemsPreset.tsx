import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import type { PresetLine } from '../../types/fas';
import type { QboAccount } from '../../utils/qboBill';
import { presetId } from '../../utils/preset';
import { colors } from '../../theme/tokens';
import { StatusChip } from '../ui/StatusChip';
import { INLINE_EDIT_SX } from './inlineEdit';
import { AccountSelect } from './AccountSelect';

const th = { py: 1.25, px: 1, fontSize: 13, fontWeight: 400, color: colors.ink, textAlign: 'left', borderBottom: `1px solid ${colors.line}`, whiteSpace: 'nowrap' } as const;
const td = { py: 0.75, px: 1, fontSize: 13, lineHeight: '20px', color: colors.ink800, verticalAlign: 'middle' } as const;
/** The account picker keeps its chevron showing so it reads as a dropdown, not a text field. */
const ACCOUNT_SX = {
  ...INLINE_EDIT_SX,
  '& .MuiAutocomplete-popupIndicator': { opacity: 1, color: colors.ink600 },
  '& .MuiAutocomplete-input': { cursor: 'pointer' },
} as const;

/**
 * Line items preset: the bill panel's numbered line table, where each line's description and account are set,
 * lines are added (+) or removed. Used for the brand-wide default and for each franchise.
 */
export function LineItemsPreset({
  lines,
  onChange,
  accounts,
  onReset,
  description,
  disabled,
  sx,
}: {
  lines: PresetLine[];
  onChange: (lines: PresetLine[]) => void;
  accounts: QboAccount[];
  onReset: () => void;
  description: string;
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
        {!disabled && (
          <Button variant="text" onClick={onReset} sx={{ height: 32, px: 1.25, fontSize: 13, fontWeight: 500, textTransform: 'none', color: colors.ink700 }}>
            Reset to default
          </Button>
        )}
      </Box>
      <Typography sx={{ mt: 0.25, fontSize: 13, color: colors.ink600 }}>{description}</Typography>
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
              {!disabled && (
                <Tooltip title="Add a line">
                  <IconButton size="small" aria-label="Add a line" onClick={addLine} sx={{ width: 28, height: 28, color: colors.ink600, '&:hover': { color: colors.greenText, bgcolor: colors.greenTextSoft } }}>
                    <AddRounded sx={{ fontSize: 18 }} />
                  </IconButton>
                </Tooltip>
              )}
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
                  disabled={disabled}
                  onChange={(e) => update(l.id, { description: e.target.value })}
                  slotProps={{ htmlInput: { 'aria-label': 'Description' }, input: { endAdornment: <EditOutlined className="hover-cue" aria-hidden /> } }}
                  sx={{ ...INLINE_EDIT_SX, ml: -1 }}
                />
              </Box>
              <Box component="td" sx={td}>
                <AccountSelect
                  value={l.account}
                  onChange={(account) => update(l.id, { account })}
                  options={accounts}
                  ariaLabel={`Account for ${l.description || 'this line'}`}
                  sx={ACCOUNT_SX}
                />
              </Box>
              <Box component="td" sx={{ ...td, textAlign: 'right' }}>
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
          ))}
        </tbody>
      </Box>
    </Box>
  );
}
