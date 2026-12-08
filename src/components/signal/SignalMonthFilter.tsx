import { useState } from 'react';
import ButtonBase from '@mui/material/ButtonBase';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import { sg } from './signalTokens';
import { relativeMonthLabel } from '../../utils/months';

/** The report's month, as a Signal text dropdown (grey 13px text and a chevron, no box). */
export function SignalMonthFilter({
  value,
  months,
  current,
  onChange,
}: {
  value: string;
  months: string[];
  /** This month (YYYY-MM): it and the one before read "This month" and "Last month". */
  current: string;
  onChange: (month: string) => void;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <ButtonBase
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        onClick={(e) => setAnchor(e.currentTarget)}
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          fontFamily: 'Inter, sans-serif',
          fontSize: 13,
          fontWeight: 400,
          lineHeight: '18px',
          color: sg.muted,
          whiteSpace: 'nowrap',
          borderRadius: '4px',
          '&:hover': { color: sg.ink },
          '&:focus-visible': { outline: `2px solid ${sg.accent}`, outlineOffset: 2 },
        }}
      >
        {relativeMonthLabel(value, current)}
        <KeyboardArrowDownRounded sx={{ fontSize: 24, ml: '9px', mr: '-6px', color: sg.icon }} />
      </ButtonBase>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} slotProps={{ paper: { sx: { maxHeight: 360, minWidth: 180 } } }}>
        {months.map((m) => (
          <MenuItem
            key={m}
            selected={m === value}
            onClick={() => {
              setAnchor(null);
              onChange(m);
            }}
            sx={{ fontSize: 13 }}
          >
            {relativeMonthLabel(m, current)}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
