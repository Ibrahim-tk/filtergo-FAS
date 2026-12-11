import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Badge from '@mui/material/Badge';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import IconButton from '@mui/material/IconButton';
import Popover from '@mui/material/Popover';
import Typography from '@mui/material/Typography';
import AccessTimeRounded from '@mui/icons-material/AccessTimeRounded';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import { colors } from '../../theme/tokens';
import { MaskIcon } from '../ui/MaskIcon';
import bell from '../../assets/icons/bell.svg';
import { useFas } from '../../state/fasStore';
import { qboBillNumber } from '../../utils/qboBill';
import type { Bill } from '../../types/fas';

/** The three things Home Office and the accountant hear about. */
type Kind = 'created' | 'failed' | 'edited';

type Note = { id: string; kind: Kind; title: string; at: Date; bill: Bill };

const KIND: Record<Kind, { icon: typeof AccessTimeRounded; color: string; bg: string }> = {
  created: { icon: AccessTimeRounded, color: colors.greenText, bg: colors.greenTextSoft },
  failed: { icon: ErrorOutlineRounded, color: colors.red, bg: colors.redSoft },
  edited: { icon: EditOutlined, color: colors.blue, bg: colors.blueSoft },
};

/** "Just now", "25m ago", "3h ago", "2d ago". */
function ago(at: Date) {
  const min = Math.max(0, Math.round((Date.now() - at.getTime()) / 60000));
  if (min < 1) return 'Just now';
  if (min < 60) return `${min}m ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

/**
 * The bell in the top bar (Home Office and the accountant): bills a scheduled run created, bills that failed to sync
 * with QuickBooks, and bills that were edited. Each note has one icon, a title, when it happened, and View bill.
 */
export function NotificationsMenu() {
  const navigate = useNavigate();
  const { bills } = useFas();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [seen, setSeen] = useState(false);

  const notes = useMemo<Note[]>(() => {
    const newest = [...bills].sort((a, b) => b.billDate.localeCompare(a.billDate) || b.id.localeCompare(a.id));
    const failed = newest.filter((b) => b.status === 'failed').slice(0, 2);
    // Edited: bills changed in Edit bill (they carry QuickBooks fields); in the demo seed, where none are, the newest bills still pending sync.
    const editedReal = newest.filter((b) => b.qbo && b.status !== 'failed');
    const edited = (editedReal.length ? editedReal : newest.filter((b) => b.status === 'pending' && !failed.includes(b))).slice(0, 2);
    const used = new Set([...failed, ...edited].map((b) => b.id));
    const created = newest.filter((b) => !used.has(b.id)).slice(0, 3);
    // One line: what happened, then the bill.
    const title = (kind: Kind) =>
      kind === 'created' ? 'Scheduled run created a new bill' : kind === 'failed' ? 'QuickBooks sync failed for bill' : 'Changes were made to bill';
    // Most recent first, a little apart.
    const order: [Kind, Bill][] = [
      ...failed.map((b) => ['failed', b] as [Kind, Bill]),
      ...created.slice(0, 1).map((b) => ['created', b] as [Kind, Bill]),
      ...edited.map((b) => ['edited', b] as [Kind, Bill]),
      ...created.slice(1).map((b) => ['created', b] as [Kind, Bill]),
    ];
    const steps = [12, 48, 140, 300, 720, 1500, 2900];
    return order.map(([kind, b], i) => ({ id: `${kind}:${b.id}`, kind, bill: b, title: title(kind), at: new Date(Date.now() - steps[i % steps.length] * 60000) }));
  }, [bills]);

  const open = (b: Bill) => {
    setAnchor(null);
    navigate(`/invoices?franchise=${encodeURIComponent(b.franchiseId)}&tab=bills&bill=${encodeURIComponent(b.id)}&at=${Date.now()}`);
  };

  return (
    <>
      <IconButton
        aria-label="Notifications"
        aria-haspopup="dialog"
        size="small"
        onClick={(e) => {
          setAnchor(e.currentTarget);
          setSeen(true);
        }}
        sx={{ color: colors.ink700 }}
      >
        <Badge variant="dot" invisible={seen || notes.length === 0} overlap="circular">
          <MaskIcon src={bell} />
        </Badge>
      </IconButton>
      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { mt: 1, width: 380, borderRadius: '12px', border: `1px solid ${colors.line}`, boxShadow: '0 12px 32px rgba(16,24,40,0.12)' } } }}
      >
        <Box sx={{ px: 2, py: 1.5, borderBottom: `1px solid ${colors.line}` }}>
          <Typography sx={{ fontSize: 14, fontWeight: 600, lineHeight: '20px', color: colors.ink }}>Notifications</Typography>
        </Box>
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, maxHeight: 420, overflowY: 'auto' }}>
          {notes.map((n) => {
            const k = KIND[n.kind];
            const Icon = k.icon;
            return (
              <Box
                component="li"
                key={n.id}
                sx={{ display: 'flex', gap: '12px', px: 2, py: '12px', '& + &': { borderTop: `1px solid ${colors.lineSoft}` } }}
              >
                <Box sx={{ flexShrink: 0, width: 32, height: 32, borderRadius: '8px', display: 'grid', placeItems: 'center', bgcolor: k.bg, color: k.color }}>
                  <Icon sx={{ fontSize: 18 }} />
                </Box>
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography noWrap title={`${n.title} ${qboBillNumber(n.bill)}`} sx={{ fontSize: 13, fontWeight: 500, lineHeight: '18px', color: colors.ink }}>
                    {n.title} {qboBillNumber(n.bill)}
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: '4px' }}>
                    <ButtonBase
                      onClick={() => open(n.bill)}
                      sx={{ fontFamily: 'inherit', fontSize: 12, fontWeight: 500, lineHeight: '16px', color: colors.ink700, borderRadius: '4px', '&:hover': { textDecoration: 'underline' } }}
                    >
                      View bill
                    </ButtonBase>
                    <Typography sx={{ fontSize: 12, lineHeight: '16px', color: colors.ink600 }}>{ago(n.at)}</Typography>
                  </Box>
                </Box>
              </Box>
            );
          })}
        </Box>
      </Popover>
    </>
  );
}
