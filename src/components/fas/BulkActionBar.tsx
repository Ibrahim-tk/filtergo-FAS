import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { StickyFooter } from '../ui/blocks';
import { colors } from '../../theme/tokens';

type Props = {
  selectedCount: number;
  label?: string;
  actions: ReactNode;
  leading?: ReactNode;
  /** Layout E: a dark pill floating over the bottom of the page instead of a full-width footer. */
  floating?: boolean;
};

export function BulkActionBar({ selectedCount, label = 'selected', actions, leading, floating }: Props) {
  if (selectedCount <= 0 && !leading) return null;
  if (floating)
    return (
      // A zero-height sticky anchor keeps the pill pinned 24px above the bottom without taking up layout space.
      <Box sx={{ position: 'sticky', bottom: 24, height: 0, zIndex: 20, pointerEvents: 'none' }}>
        <Box
          role="region"
          aria-label="Selection actions"
          sx={{
            position: 'absolute',
            bottom: 0,
            left: '50%',
            transform: 'translateX(-50%)',
            pointerEvents: 'auto',
            display: 'flex',
            alignItems: 'center',
            gap: 3,
            pl: 2.5,
            pr: 1,
            py: 1,
            borderRadius: '12px',
            bgcolor: colors.ink,
            color: colors.paper,
            boxShadow: '0 12px 32px rgba(16, 24, 40, 0.24), 0 2px 6px rgba(16, 24, 40, 0.12)',
            whiteSpace: 'nowrap',
            animation: 'bulkBarIn 180ms ease-out',
            '@keyframes bulkBarIn': { from: { opacity: 0, transform: 'translate(-50%, 8px)' }, to: { opacity: 1, transform: 'translate(-50%, 0)' } },
          }}
        >
          {leading}
          <Typography sx={{ fontSize: 14, fontWeight: 500, color: 'inherit' }}>
            {selectedCount} {label}
          </Typography>
          <Box sx={{ display: 'flex', gap: 1 }}>{actions}</Box>
        </Box>
      </Box>
    );
  return (
    <StickyFooter>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        {leading}
        {selectedCount > 0 && (
          <Typography sx={{ fontWeight: 600 }}>
            {selectedCount} {label}
          </Typography>
        )}
      </Box>
      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>{actions}</Box>
    </StickyFooter>
  );
}

export function BulkPrimaryButton({ children, ...props }: React.ComponentProps<typeof Button>) {
  return (
    <Button variant="contained" {...props}>
      {children}
    </Button>
  );
}
