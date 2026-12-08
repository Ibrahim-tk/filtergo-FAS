import { Fragment, useState } from 'react';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import { MaskIcon } from '../ui/MaskIcon';
import { sg, sgSize } from './signalTokens';
import home from '../../assets/icons/home.svg';

export type SignalCrumb = {
  /** Grey label in front of the value ("Franchise"). */
  prefix?: string;
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange?: (value: string) => void;
};

function CrumbMenu({ crumb }: { crumb: SignalCrumb }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '5px', flexShrink: 0, whiteSpace: 'nowrap' }}>
      {crumb.prefix && <Box component="span" sx={{ color: sg.subtle, fontWeight: 400 }}>{crumb.prefix}</Box>}
      <ButtonBase
        onClick={(e) => setAnchor(e.currentTarget)}
        aria-haspopup="menu"
        aria-label={`${crumb.prefix ?? ''} ${crumb.label}`.trim()}
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          fontFamily: 'inherit',
          fontSize: 'inherit',
          lineHeight: 'inherit',
          fontWeight: 500,
          color: sg.ink,
          borderRadius: '4px',
          transition: 'color 120ms ease',
          '&:hover': { color: sg.accent },
          '&:focus-visible': { outline: `2px solid ${sg.accent}`, outlineOffset: 2 },
        }}
      >
        <Box component="span" sx={{ textDecoration: 'underline', textUnderlineOffset: '2px', textDecorationThickness: '1px' }}>
          {crumb.label}
        </Box>
        <KeyboardArrowDownRounded sx={{ fontSize: 22, ml: '3px', mr: '-2px' }} />
      </ButtonBase>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} slotProps={{ paper: { sx: { maxHeight: 360, minWidth: 200 } } }}>
        {crumb.options.map((o) => (
          <MenuItem
            key={o.value}
            selected={o.value === crumb.value}
            onClick={() => {
              setAnchor(null);
              crumb.onChange?.(o.value);
            }}
            sx={{ fontSize: 14 }}
          >
            {o.label}
          </MenuItem>
        ))}
      </Menu>
    </Box>
  );
}

/** Signal filter breadcrumb: a home tile, then `/`-separated dropdowns that scope the page. */
export function SignalBreadcrumbs({ crumbs }: { crumbs: SignalCrumb[] }) {
  return (
    <Box
      component="nav"
      aria-label="Filters"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: '14px',
        minHeight: sgSize.breadcrumbHeight,
        px: { xs: '16px', md: `${sgSize.gutter}px` },
        bgcolor: sg.paper,
        borderBottom: `1px solid ${sg.line}`,
        fontFamily: 'Inter, sans-serif',
        fontSize: 14,
        lineHeight: '20px',
        overflowX: 'auto',
        scrollbarWidth: 'none',
        '&::-webkit-scrollbar': { display: 'none' },
      }}
    >
      <Box sx={{ width: 36, height: 36, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: '6px', bgcolor: sg.accentSoft, color: sg.accent }}>
        <MaskIcon src={home} size={18} />
      </Box>
      {crumbs.map((c) => (
        <Fragment key={`${c.prefix ?? ''}${c.label}`}>
          <Box component="span" aria-hidden sx={{ color: sg.slash, flexShrink: 0, mr: '1px' }}>
            /
          </Box>
          <CrumbMenu crumb={c} />
        </Fragment>
      ))}
    </Box>
  );
}
