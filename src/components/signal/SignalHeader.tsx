import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Divider from '@mui/material/Divider';
import ListItemIcon from '@mui/material/ListItemIcon';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import { useAuth } from '../../state/auth';
import { MaskIcon } from '../ui/MaskIcon';
import { AccountAvatar } from '../ui/AccountAvatar';
import { sg, sgSize } from './signalTokens';
import logo from '../../assets/icons/logo.svg';
import bell from '../../assets/icons/bell.svg';
import swoosh from '../../assets/icons/swoosh.svg';

const NAV = ['FilterGo Hub', 'Lots', 'SET', 'Edge', 'Ticketing System', 'FAS'] as const;
export type SignalNavItem = (typeof NAV)[number];

/** Signal platform header: logo, product links (the active one on a soft green pill), bell and the signed-in user. */
export function SignalHeader({ active = 'FAS', menuExtra }: { active?: SignalNavItem; /** Extra content in the account menu, above Log out (the demo layout switch). */ menuExtra?: ReactNode }) {
  const navigate = useNavigate();
  const { session, logout } = useAuth();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  return (
    <Box
      component="header"
      sx={{
        display: 'flex',
        flexWrap: { xs: 'wrap', lg: 'nowrap' },
        alignItems: 'center',
        justifyContent: 'space-between',
        columnGap: 3,
        minHeight: sgSize.headerHeight,
        px: { xs: '16px', md: `${sgSize.headerPx}px` },
        bgcolor: sg.paper,
        borderBottom: `1px solid ${sg.line}`,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', py: { xs: 2, lg: 0 } }}>
        <Box component="img" src={logo} alt="FilterGo" sx={{ height: 32, width: 'auto', display: 'block' }} />
      </Box>

      <Box
        component="nav"
        aria-label="Platforms"
        sx={{
          order: { xs: 3, lg: 0 },
          width: { xs: '100%', lg: 'auto' },
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          overflowX: 'auto',
          scrollbarWidth: 'none',
          '&::-webkit-scrollbar': { display: 'none' },
          pb: { xs: 1.5, lg: 0 },
        }}
      >
        {NAV.map((label) => {
          const on = label === active;
          return (
            <ButtonBase
              key={label}
              aria-current={on ? 'page' : undefined}
              sx={{
                flexShrink: 0,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                height: 40,
                pl: '15px',
                pr: '16px',
                borderRadius: '8px',
                fontFamily: 'Inter, sans-serif',
                fontSize: 15,
                fontWeight: 500,
                lineHeight: '20px',
                whiteSpace: 'nowrap',
                color: on ? sg.accent : sg.body,
                bgcolor: on ? sg.accentSoft : 'transparent',
                transition: 'background-color 120ms ease, color 120ms ease',
                '&:hover': { color: on ? sg.accent : sg.ink, bgcolor: on ? sg.accentSoft : sg.tile },
                '&:focus-visible': { outline: `2px solid ${sg.accent}`, outlineOffset: 1 },
              }}
            >
              <MaskIcon src={swoosh} sx={{ width: 23, height: 13 }} />
              {label}
            </ButtonBase>
          );
        })}
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: '16px', md: '24px' } }}>
        <ButtonBase aria-label="Notifications" sx={{ color: sg.icon, borderRadius: '6px', p: '2px' }}>
          <MaskIcon src={bell} size={21} />
        </ButtonBase>
        <ButtonBase
          onClick={(e) => setAnchor(e.currentTarget)}
          aria-haspopup="menu"
          sx={{ display: 'flex', alignItems: 'center', gap: '9px', borderRadius: '6px', textAlign: 'left', fontFamily: 'Inter, sans-serif' }}
        >
          <AccountAvatar name={session?.name ?? ''} size={32} person />
          <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
            <Typography sx={{ fontFamily: 'inherit', fontSize: 15, fontWeight: 500, lineHeight: '20px', color: sg.body }} noWrap>
              {session?.name ?? ''}
            </Typography>
            <Typography sx={{ fontFamily: 'inherit', fontSize: 13, fontWeight: 400, lineHeight: '17px', mt: '1px', color: sg.subtle }} noWrap>
              {session?.title ?? ''}
            </Typography>
          </Box>
          <KeyboardArrowDownRounded sx={{ fontSize: 16, color: sg.icon }} />
        </ButtonBase>
        <Menu
          anchorEl={anchor}
          open={!!anchor}
          onClose={() => setAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          {session && (
            <Box sx={{ px: 2, py: 1, minWidth: 220 }}>
              <Typography sx={{ fontSize: 12, color: sg.subtle }}>Signed in as</Typography>
              <Typography sx={{ fontSize: 13, fontWeight: 600, color: sg.ink }} noWrap>
                {session.email}
              </Typography>
            </Box>
          )}
          {session && <Divider sx={{ my: 0.5 }} />}
          {menuExtra && (
            <Box sx={{ px: 2, py: 1 }}>{menuExtra}</Box>
          )}
          {menuExtra && <Divider sx={{ my: 0.5 }} />}
          <MenuItem
            onClick={() => {
              setAnchor(null);
              logout();
              navigate('/login', { replace: true });
            }}
            sx={{ fontSize: 13, color: '#B32318' }}
          >
            <ListItemIcon sx={{ minWidth: 30, color: 'inherit' }}>
              <LogoutRounded fontSize="small" />
            </ListItemIcon>
            Log out
          </MenuItem>
        </Menu>
      </Box>
    </Box>
  );
}
