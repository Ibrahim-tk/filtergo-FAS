import { useState, type ReactNode } from 'react';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import MoreVertRounded from '@mui/icons-material/MoreVertRounded';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Tooltip from '@mui/material/Tooltip';
import { colors } from '../../theme/tokens';

/**
 * Layout E row actions, shared by the invoice and bill tables: one grey segmented group with hairline splits,
 * holding icon buttons (View, Edit) and, where an action needs its word, a text button (Approve).
 */
export function RowActionGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box
      role="group"
      aria-label={label}
      sx={{
        display: 'inline-flex',
        alignItems: 'stretch',
        overflow: 'hidden',
        borderRadius: '6px',
        border: `1px solid ${colors.line}`,
        bgcolor: colors.surface,
        '& > * + *': { borderLeft: `1px solid ${colors.line}` },
      }}
    >
      {children}
    </Box>
  );
}

type ActionProps = {
  label: string;
  hoverColor: string;
  hoverBg: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
};

function RowAction({ label, hoverColor, hoverBg, disabled, onClick, children, text }: ActionProps & { text?: boolean }) {
  return (
    <Tooltip title={text ? '' : label}>
      <span style={{ display: 'inline-flex' }}>
        <ButtonBase
          aria-label={label}
          disabled={disabled}
          onClick={(e) => {
            e.stopPropagation();
            onClick();
          }}
          sx={{
            height: 28,
            // Text actions share one width, so "Approve" and "View" line up from row to row.
            ...(text ? { minWidth: 76, px: 1.25, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', whiteSpace: 'nowrap' } : { width: 32 }),
            color: colors.ink700,
            transition: 'color 120ms ease, background-color 120ms ease',
            '& svg': { fontSize: 17 },
            '&:hover': { color: hoverColor, bgcolor: hoverBg },
            '&:focus-visible': { outline: `2px solid ${colors.green}`, outlineOffset: -2 },
            '&.Mui-disabled': { color: colors.ink500, opacity: 0.6 },
          }}
        >
          {children}
        </ButtonBase>
      </span>
    </Tooltip>
  );
}

/** An icon action; the label shows as its tooltip. */
export function RowIcon(props: ActionProps) {
  return <RowAction {...props} />;
}

/** A worded action (Approve) in the same group. */
export function RowTextAction(props: ActionProps) {
  return <RowAction {...props} text />;
}

export type RowMenuItem = { label: string; icon: ReactNode; onClick: () => void };

/** Row actions folded into one ⋮ button: a small menu of the actions this row allows. */
export function RowMenu({ label, items }: { label: string; items: RowMenuItem[] }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  if (!items.length) return null;
  return (
    <>
      <IconButton
        size="small"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        onClick={(e) => {
          e.stopPropagation();
          setAnchor(e.currentTarget);
        }}
        sx={{ width: 28, height: 28, color: colors.ink700, '& svg': { fontSize: 18 }, '&:hover': { color: colors.ink, bgcolor: colors.surface } }}
      >
        <MoreVertRounded />
      </IconButton>
      <Menu
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        onClick={(e) => e.stopPropagation()}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { minWidth: 160 } } }}
      >
        {items.map((it) => (
          <MenuItem
            key={it.label}
            onClick={() => {
              setAnchor(null);
              it.onClick();
            }}
            sx={{ fontSize: 14, gap: 1.25, '& svg': { fontSize: 18, color: colors.ink600 } }}
          >
            {it.icon}
            {it.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
