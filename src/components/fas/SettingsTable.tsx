import type { ReactNode } from 'react';
import { polish } from '../../theme/polish';
import Box from '@mui/material/Box';
import { colors } from '../../theme/tokens';

export type SettingsTableRow = { key: string; label: ReactNode; description: ReactNode; control: ReactNode };

const th = { py: 1.25, px: polish.cellPx, fontSize: 12, fontWeight: 500, color: colors.ink600, textAlign: 'left', borderBottom: `1px solid ${colors.line}`, whiteSpace: 'nowrap' } as const;
const td = { py: 1, px: polish.cellPx, borderBottom: `1px solid ${colors.line}`, verticalAlign: 'middle' } as const;

/** Settings as a table: each setting's name, what it does, and its field on the right. */
export function SettingsTable({ rows, nameLabel = 'Setting', valueLabel = 'Value' }: { rows: SettingsTableRow[]; nameLabel?: string; valueLabel?: string }) {
  return (
    <Box sx={{ mt: 1.5, borderTop: `1px solid ${colors.line}`, overflowX: 'auto' }}>
      <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', minWidth: 600 }}>
        <thead>
          <tr>
            <Box component="th" sx={{ ...th, width: '20%' }}>{nameLabel}</Box>
            <Box component="th" sx={th}>Description</Box>
            <Box component="th" sx={{ ...th, width: 260 }}>{valueLabel}</Box>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <Box component="td" sx={{ ...td, fontSize: 14, fontWeight: 500, color: colors.ink, whiteSpace: 'nowrap' }}>{r.label}</Box>
              <Box component="td" sx={{ ...td, fontSize: 14, color: colors.ink600 }}>{r.description}</Box>
              <Box component="td" sx={td}>{r.control}</Box>
            </tr>
          ))}
        </tbody>
      </Box>
    </Box>
  );
}
