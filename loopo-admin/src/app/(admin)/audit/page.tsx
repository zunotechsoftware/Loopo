'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Box, Card, Typography, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TextField, Button, Alert, CircularProgress, Pagination, Chip, Dialog, DialogTitle, DialogContent,
  DialogActions, IconButton, Tooltip,
} from '@mui/material';
import { Download, Visibility, RestartAlt } from '@mui/icons-material';
import { auditLogsService } from '@/services/admin.service';

interface AuditLog {
  id: string;
  action: string;
  entity: string;
  entityId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  oldValues?: unknown;
  newValues?: unknown;
  createdAt: string;
  user?: { id: string; email?: string | null; firstName?: string | null; lastName?: string | null } | null;
}

const PAGE_SIZE = 25;

/** Audit Logs. The sidebar linked to /audit but the page didn't exist (404);
 * the backend's /admin/audit-logs API already records every admin action. */
export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const [entity, setEntity] = useState('');
  const [applied, setApplied] = useState({ action: '', entity: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AuditLog | null>(null);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await auditLogsService.getAll({
        page,
        limit: PAGE_SIZE,
        action: applied.action || undefined,
        entity: applied.entity || undefined,
      });
      const d = res.data?.data;
      setLogs(Array.isArray(d?.items) ? d.items : []);
      setTotal(typeof d?.total === 'number' ? d.total : 0);
    } catch (e: any) {
      setError(e?.response?.status === 403 ? 'You do not have permission to view audit logs.' : 'Could not load audit logs. Is the backend reachable?');
    } finally {
      setLoading(false);
    }
  }, [page, applied]);

  useEffect(() => { load(); }, [load]);

  const apply = () => {
    setPage(1);
    setApplied({ action: action.trim().toUpperCase(), entity: entity.trim() });
  };

  const reset = () => {
    setAction('');
    setEntity('');
    setPage(1);
    setApplied({ action: '', entity: '' });
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const res = await auditLogsService.export({ action: applied.action || undefined, entity: applied.entity || undefined });
      const url = URL.createObjectURL(res.data as Blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError('Could not export audit logs.');
    } finally {
      setExporting(false);
    }
  };

  const who = (l: AuditLog) =>
    l.user ? `${l.user.firstName || ''} ${l.user.lastName || ''}`.trim() || l.user.email || l.user.id : 'System';

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700, mb: 0.5 }}>Audit Logs</Typography>
          <Typography variant="body2" color="text.secondary">Who did what, and when, across the admin portal.</Typography>
        </Box>
        <Button variant="outlined" startIcon={<Download />} onClick={exportCsv} disabled={exporting} sx={{ textTransform: 'none', borderRadius: 2 }}>
          {exporting ? 'Exporting…' : 'Export CSV'}
        </Button>
      </Box>

      <Card sx={{ p: 2, borderRadius: 2, border: '1px solid #e2e8f0', boxShadow: 'none' }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr auto auto' }, gap: 1.5, mb: 2 }}>
          <TextField size="small" label="Action" placeholder="e.g. APPROVE_PRODUCT" value={action}
            onChange={(e) => setAction(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && apply()} />
          <TextField size="small" label="Entity" placeholder="e.g. Product" value={entity}
            onChange={(e) => setEntity(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && apply()} />
          <Button variant="contained" onClick={apply} sx={{ textTransform: 'none' }}>Apply</Button>
          <Button onClick={reset} startIcon={<RestartAlt />} sx={{ textTransform: 'none' }}>Reset</Button>
        </Box>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Time</TableCell>
                <TableCell>User</TableCell>
                <TableCell>Action</TableCell>
                <TableCell>Entity</TableCell>
                <TableCell>Entity ID</TableCell>
                <TableCell>IP</TableCell>
                <TableCell align="right">Details</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={7} align="center" sx={{ py: 4 }}><CircularProgress size={28} /></TableCell></TableRow>
              ) : logs.length === 0 ? (
                <TableRow><TableCell colSpan={7} align="center" sx={{ py: 4, color: 'text.secondary' }}>No audit entries found.</TableCell></TableRow>
              ) : logs.map((l) => (
                <TableRow key={l.id} hover>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{new Date(l.createdAt).toLocaleString('en-IN')}</TableCell>
                  <TableCell>{who(l)}</TableCell>
                  <TableCell><Chip size="small" label={l.action} sx={{ fontWeight: 600 }} /></TableCell>
                  <TableCell>{l.entity}</TableCell>
                  <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.75rem' }}>{l.entityId ? `${l.entityId.slice(0, 8)}…` : '—'}</TableCell>
                  <TableCell>{l.ipAddress || '—'}</TableCell>
                  <TableCell align="right">
                    <Tooltip title="View details"><IconButton size="small" onClick={() => setSelected(l)}><Visibility fontSize="small" /></IconButton></Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 2 }}>
          <Typography variant="body2" color="text.secondary">{total.toLocaleString()} entries</Typography>
          <Pagination count={Math.max(1, Math.ceil(total / PAGE_SIZE))} page={page} onChange={(_, p) => setPage(p)} size="small" />
        </Box>
      </Card>

      <Dialog open={!!selected} onClose={() => setSelected(null)} fullWidth maxWidth="md">
        <DialogTitle sx={{ fontWeight: 700 }}>{selected?.action}</DialogTitle>
        <DialogContent dividers>
          {selected && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {[
                ['Time', new Date(selected.createdAt).toLocaleString('en-IN')],
                ['User', who(selected)],
                ['Entity', `${selected.entity}${selected.entityId ? ` (${selected.entityId})` : ''}`],
                ['IP address', selected.ipAddress || '—'],
                ['User agent', selected.userAgent || '—'],
              ].map(([k, v]) => (
                <Box key={k} sx={{ display: 'flex', gap: 2 }}>
                  <Typography variant="body2" color="text.secondary" sx={{ minWidth: 110 }}>{k}</Typography>
                  <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>{v}</Typography>
                </Box>
              ))}
              {(['oldValues', 'newValues'] as const).map((key) =>
                selected[key] ? (
                  <Box key={key} sx={{ mt: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>{key === 'oldValues' ? 'Before' : 'After'}</Typography>
                    <Box component="pre" sx={{ m: 0, p: 1.5, bgcolor: '#f8fafc', borderRadius: 1, fontSize: '0.75rem', overflow: 'auto', maxHeight: 240 }}>
                      {JSON.stringify(selected[key], null, 2)}
                    </Box>
                  </Box>
                ) : null,
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setSelected(null)}>Close</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
