import type { ReactNode } from 'react';
import ButtonBase from '@mui/material/ButtonBase';
import { sg } from './signalTokens';

/** Signal table link: plain underlined text that turns green on hover. */
export function SignalLink({ children, onClick, label }: { children: ReactNode; onClick: () => void; label: string }) {
  return (
    <ButtonBase
      disableRipple
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      sx={{
        fontFamily: 'inherit',
        fontSize: 'inherit',
        lineHeight: 'inherit',
        fontWeight: 'inherit',
        color: 'inherit',
        textDecoration: 'underline',
        textUnderlineOffset: '2px',
        textDecorationThickness: '1px',
        verticalAlign: 'baseline',
        borderRadius: '2px',
        transition: 'color 120ms ease',
        '&:hover': { color: sg.accent },
        '&:focus-visible': { color: sg.accent, outline: `2px solid ${sg.accent}`, outlineOffset: 1 },
      }}
    >
      {children}
    </ButtonBase>
  );
}
