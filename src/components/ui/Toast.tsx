import { createContext, useCallback, useContext, useEffect, useRef, useState, type AnimationEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import { colors } from '../../theme/tokens';

export type ToastVariant = 'success' | 'error';
type ToastOptions = { variant?: ToastVariant; description?: string };
type ToastItem = { id: number; title: string; description?: string; variant: ToastVariant };

/** How long a toast stays before it slides away. */
const TOAST_MS = 6000;

const ToastContext = createContext<(title: string, options?: ToastOptions) => void>(() => undefined);

/** `notify(title, { variant, description })`: shows the app's toast; a new one replaces the one on screen. */
export function useToast() {
  return useContext(ToastContext);
}

const VARIANT = {
  success: { fill: '#D1FADF', ring: '#ECFDF3', stroke: '#039855' },
  error: { fill: '#FEE4E2', ring: '#FEF3F2', stroke: '#D92D20' },
} as const;

function ToastIcon({ variant }: { variant: ToastVariant }) {
  const v = VARIANT[variant];
  return (
    // A featured icon: the glyph on a soft circle with a lighter ring around it.
    <Box aria-hidden sx={{ flexShrink: 0, width: 32, height: 32, position: 'relative' }}>
      <Box sx={{ position: 'absolute', top: -4, left: -5, width: 40, height: 40, borderRadius: '28px', bgcolor: v.fill, boxShadow: `0 0 0 6px ${v.ring}`, display: 'grid', placeItems: 'center' }}>
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
          <path d="M10 18.333a8.333 8.333 0 1 0 0-16.667 8.333 8.333 0 0 0 0 16.667Z" stroke={v.stroke} strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round" />
          {variant === 'success' ? (
            <path d="M6.458 10l2.292 2.292L13.542 7.5" stroke={v.stroke} strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round" />
          ) : (
            <>
              <path d="M10 8.333V11.667" stroke={v.stroke} strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M10 14.167h.008" stroke={v.stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </>
          )}
        </svg>
      </Box>
    </Box>
  );
}

/**
 * The app's one toast, top right: a white card with a success or error icon, a title (and optional description) and a
 * close button. It slides in from the right, stays 6s, then slides back out. Success is announced politely to screen
 * readers, errors at once.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [item, setItem] = useState<ToastItem | null>(null);
  const [leaving, setLeaving] = useState(false);
  const seq = useRef(0);

  const notify = useCallback((title: string, options: ToastOptions = {}) => {
    seq.current += 1;
    setLeaving(false);
    setItem({ id: seq.current, title, description: options.description, variant: options.variant ?? 'success' });
  }, []);

  useEffect(() => {
    if (!item || leaving) return undefined;
    const t = window.setTimeout(() => setLeaving(true), TOAST_MS);
    return () => window.clearTimeout(t);
  }, [item, leaving]);

  const onAnimationEnd = (e: AnimationEvent) => {
    if (e.target === e.currentTarget && leaving) {
      setItem(null);
      setLeaving(false);
    }
  };

  const error = item?.variant === 'error';
  return (
    <ToastContext.Provider value={notify}>
      {children}
      {item &&
        createPortal(
          <Box
            role={error ? 'alert' : 'status'}
            aria-live={error ? 'assertive' : 'polite'}
            sx={{ position: 'fixed', top: 24, right: 24, zIndex: 3500, maxWidth: 'min(400px, calc(100vw - 48px))', pointerEvents: 'none' }}
          >
            <Box
              key={item.id}
              onAnimationEnd={onAnimationEnd}
              sx={{
                pointerEvents: 'auto',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 2,
                p: 2,
                bgcolor: colors.paper,
                borderRadius: '8px',
                boxShadow: '0 12px 16px -4px rgba(16, 24, 40, 0.10), 0 4px 6px -2px rgba(16, 24, 40, 0.05)',
                animation: leaving ? 'toastOut 320ms cubic-bezier(0.4, 0, 1, 1) both' : 'toastIn 420ms cubic-bezier(0.22, 1, 0.36, 1) both',
              }}
            >
              <Box sx={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'flex-start', gap: 2.5 }}>
                <ToastIcon variant={item.variant} />
                <Box sx={{ flex: 1, minWidth: 0, pt: '2px', display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                  <Typography sx={{ fontSize: 16, fontWeight: 700, lineHeight: '24px', color: colors.ink }}>{item.title}</Typography>
                  {item.description && <Typography sx={{ fontSize: 14, lineHeight: '20px', color: colors.ink700 }}>{item.description}</Typography>}
                </Box>
              </Box>
              <ButtonBase
                aria-label="Dismiss notification"
                onClick={() => setLeaving(true)}
                sx={{ flexShrink: 0, width: 36, height: 36, mt: -1, mr: -1, borderRadius: '8px', color: colors.ink, transition: 'background-color 120ms', '&:hover': { bgcolor: colors.surface } }}
              >
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
                  <path d="M15 5 5 15M5 5l10 10" stroke="currentColor" strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </ButtonBase>
            </Box>
          </Box>,
          document.body,
        )}
    </ToastContext.Provider>
  );
}
