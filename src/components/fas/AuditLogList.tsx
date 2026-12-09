import { useMemo, useState } from 'react';
import { APP_TIME_ZONE } from '../../utils/period';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import SearchRounded from '@mui/icons-material/SearchRounded';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import type { AuditEntry } from '../../types/fas';
import { colors } from '../../theme/tokens';

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { timeZone: APP_TIME_ZONE, month: '2-digit', day: '2-digit', year: '2-digit', hour: 'numeric', minute: '2-digit' });
/** What changed, e.g. "Changed royalty from 20% to 25% and territory from 3% to 0%". */
function action(e: AuditEntry) {
  if (e.note) return e.note;
  const parts = [
    e.before.royaltyPct !== e.after.royaltyPct && `royalty from ${e.before.royaltyPct}% to ${e.after.royaltyPct}%`,
    e.before.feePct !== e.after.feePct && `territory from ${e.before.feePct}% to ${e.after.feePct}%`,
  ].filter(Boolean);
  return parts.length ? `Changed ${parts.join(' and ')}` : 'Saved rates';
}

const COLUMNS: { key: string; label: string; value: (e: AuditEntry) => string }[] = [
  { key: 'who', label: 'User', value: (e) => e.who },
  { key: 'action', label: 'Action', value: action },
  { key: 'scope', label: 'Scope', value: (e) => e.scope },
  { key: 'at', label: 'Date', value: (e) => when(e.at) },
];

const th = { py: 1.5, px: 2, fontSize: 13, fontWeight: 500, color: colors.ink, textAlign: 'left', borderBottom: `1px solid ${colors.line}`, whiteSpace: 'nowrap' } as const;
const td = { py: 1.75, px: 2, fontSize: 14, color: colors.ink600, borderBottom: `1px solid ${colors.line}`, whiteSpace: 'nowrap' } as const;

/** Just the franchise: older entries carried its location too ("FG0002 / Houston, TX"). */
const franchiseOnly = (scope: string) => scope.split(' / ')[0];

/**
 * One row per change: when the same person makes the same rate change to several franchises on the same day,
 * the franchises share a row ("FG0002, FG0003"), timed at the latest of them.
 */
function mergeEntries(entries: AuditEntry[]): AuditEntry[] {
  const rows: AuditEntry[] = [];
  const byKey = new Map<string, AuditEntry>();
  for (const e of [...entries].sort((a, b) => b.at.localeCompare(a.at))) {
    const scope = franchiseOnly(e.scope);
    if (scope === 'Global') {
      rows.push({ ...e, scope });
      continue;
    }
    const key = `${e.who}|${action(e)}|${new Date(e.at).toLocaleDateString('en-CA', { timeZone: APP_TIME_ZONE })}`;
    const row = byKey.get(key);
    if (!row) {
      const fresh = { ...e, scope };
      byKey.set(key, fresh);
      rows.push(fresh);
    } else if (!row.scope.split(', ').includes(scope)) {
      row.scope = [...row.scope.split(', '), scope].sort().join(', ');
    }
  }
  return rows;
}

/** Rate change log: search and export, a plain table (newest first), and paging. */
export function AuditLogList({ entries }: { entries: AuditEntry[] }) {
  const [query, setQuery] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [page, setPage] = useState(0);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return mergeEntries(entries).filter((e) => !q || COLUMNS.some((c) => c.value(e).toLowerCase().includes(q)));
  }, [entries, query]);
  const pages = Math.max(1, Math.ceil(rows.length / perPage));
  const current = Math.min(page, pages - 1);
  const shown = rows.slice(current * perPage, current * perPage + perPage);

  const exportCsv = () => {
    const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const csv = [COLUMNS.map((c) => cell(c.label)).join(','), ...rows.map((e) => COLUMNS.map((c) => cell(c.value(e))).join(','))].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'audit-log.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Box sx={{ pt: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2 }}>
        <TextField
          size="small"
          placeholder="Search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
          slotProps={{
            htmlInput: { 'aria-label': 'Search' },
            input: { startAdornment: <InputAdornment position="start"><SearchRounded sx={{ fontSize: 20, color: colors.ink600 }} /></InputAdornment> },
          }}
          sx={{ width: 280, '& .MuiOutlinedInput-root': { height: 40, borderRadius: '8px', fontSize: 14 } }}
        />
        <Button variant="outlined" color="secondary" startIcon={<FileDownloadOutlined />} onClick={exportCsv} disabled={!rows.length}>
          Export
        </Button>
      </Box>

      <Box sx={{ overflowX: 'auto' }}>
        <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', borderTop: `1px solid ${colors.line}` }}>
          <thead>
            <tr>
              {COLUMNS.map((c) => (
                <Box component="th" key={c.key} sx={th}>{c.label}</Box>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((e) => (
              <tr key={e.id}>
                {COLUMNS.map((c, i) => (
                  <Box component="td" key={c.key} sx={{ ...td, ...(i === 0 && { color: colors.ink, fontWeight: 500 }) }}>
                    {c.value(e)}
                  </Box>
                ))}
              </tr>
            ))}
            {!shown.length && (
              <tr>
                <Box component="td" colSpan={COLUMNS.length} sx={{ ...td, textAlign: 'center' }}>
                  No changes
                </Box>
              </tr>
            )}
          </tbody>
        </Box>
      </Box>

      <Box sx={{ mt: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography sx={{ fontSize: 14, color: colors.ink }}>Rows per page:</Typography>
          <Select
            variant="standard"
            disableUnderline
            value={perPage}
            onChange={(e) => {
              setPerPage(Number(e.target.value));
              setPage(0);
            }}
            inputProps={{ 'aria-label': 'Rows per page' }}
            sx={{ fontSize: 14 }}
          >
            {[10, 25, 50].map((n) => (
              <MenuItem key={n} value={n} sx={{ fontSize: 14 }}>
                {n}
              </MenuItem>
            ))}
          </Select>
        </Box>
        <Typography sx={{ fontSize: 14, color: colors.ink }}>
          {rows.length ? `${current * perPage + 1}–${current * perPage + shown.length} of ${rows.length}` : '0 of 0'}
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <IconButton size="small" aria-label="Previous page" disabled={current === 0} onClick={() => setPage(current - 1)} sx={{ border: `1px solid ${colors.line}` }}>
            <ChevronLeftRounded fontSize="small" />
          </IconButton>
          <IconButton size="small" aria-label="Next page" disabled={current >= pages - 1} onClick={() => setPage(current + 1)} sx={{ border: `1px solid ${colors.line}` }}>
            <ChevronRightRounded fontSize="small" />
          </IconButton>
        </Box>
      </Box>
    </Box>
  );
}
