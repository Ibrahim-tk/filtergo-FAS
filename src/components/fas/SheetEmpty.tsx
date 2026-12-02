import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { colors } from '../../theme/tokens';
import { polish } from '../../theme/polish';

/**
 * Empty table body (layout E): an icon, a title that names the cause, one line on what to do,
 * and at most one action that gets the user back to rows (clear search, show all).
 */
export function SheetEmpty({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <Box
      role="status"
      sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', py: 10, px: 2 }}
    >
      <Box
        aria-hidden
        sx={{
          width: 48,
          height: 48,
          borderRadius: '50%',
          bgcolor: colors.surfaceAlt,
          boxShadow: `inset 0 0 0 1px ${colors.line}`,
          color: colors.ink600,
          display: 'grid',
          placeItems: 'center',
          mb: 2,
          '& svg': { fontSize: 22 },
        }}
      >
        {icon}
      </Box>
      <Typography sx={{ fontSize: 15, fontWeight: 600, color: colors.ink, lineHeight: '22px' }}>{title}</Typography>
      {description && (
        <Typography sx={{ mt: 0.5, fontSize: 13, color: colors.ink600, lineHeight: '20px', maxWidth: 360 }}>
          {description}
        </Typography>
      )}
      {action && (
        <Button
          variant="outlined"
          color="inherit"
          onClick={action.onClick}
          sx={{
            mt: 2.5,
            height: polish.control.sm,
            px: 1.75,
            fontSize: 13,
            fontWeight: 500,
            color: colors.ink,
            borderColor: colors.line,
            '&:hover': { borderColor: colors.ink500, bgcolor: colors.surfaceAlt },
          }}
        >
          {action.label}
        </Button>
      )}
    </Box>
  );
}
