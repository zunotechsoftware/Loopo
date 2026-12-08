'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Card,
  Typography,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  IconButton,
  Alert,
  LinearProgress,
  FormControlLabel,
  Switch,
  Tooltip,
} from '@mui/material';
import {
  CloudUpload,
  Download,
  CheckCircle,
  PlayArrow,
  AssignmentTurnedIn,
  DescriptionOutlined,
  DeleteOutline,
} from '@mui/icons-material';
import api from '@/services/api';
import { categoriesService, usersService } from '@/services/admin.service';

/**
 * Bulk listing import from CSV.
 *
 * This page used to be a static mock: a hardcoded upload history and no
 * handlers on "Choose File", "Download Sample File", the history download
 * buttons or "Next". It now parses a real CSV, validates every row against
 * real sellers and categories, creates listings through POST /admin/products,
 * and keeps an upload history (stored in this browser) whose download button
 * returns the per-row result report.
 */

const COLUMNS = [
  'seller_email', 'title', 'description', 'category', 'subcategory',
  'condition', 'price', 'negotiable', 'city', 'state',
] as const;
type Column = typeof COLUMNS[number];
type Row = Record<Column, string>;

const CONDITIONS: Record<string, string> = {
  new: 'NEW', 'brand new': 'NEW', like_new: 'LIKE_NEW', 'like new': 'LIKE_NEW',
  good: 'GOOD', fair: 'FAIR', poor: 'POOR',
};

const MAX_ROWS = 500;
const HISTORY_KEY = 'loopo_admin_bulk_history';

interface HistoryEntry {
  id: string;
  name: string;
  records: number;
  created: number;
  failed: number;
  date: string;
  /** Result report CSV (original columns + result + error). */
  report: string;
}

interface Category { id: string; name: string; parentId: string | null }

// ── CSV helpers ─────────────────────────────────────────────────────────────
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((v) => v.trim() !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((v) => v.trim() !== '')) rows.push(row);
  return rows;
}

const csvCell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const toCsv = (rows: string[][]) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n');

function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const SAMPLE_CSV = toCsv([
  [...COLUMNS],
  ['seller@example.com', 'iPhone 13 128GB Blue', 'Well kept, battery health 89%, with original box and charger.', 'Mobiles', 'Mobile Phones', 'like new', '42000', 'yes', 'Bangalore', 'Karnataka'],
  ['seller@example.com', 'Wooden study table', 'Solid wood study table, 4ft x 2ft, minor scratches on top.', 'Furniture', '', 'good', '3500', 'no', 'Mumbai', 'Maharashtra'],
]);

function loadHistory(): HistoryEntry[] {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch { return []; }
}

export default function BulkUploadPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [sellerIds, setSellerIds] = useState<Record<string, string | null>>({});
  const [checkingSellers, setCheckingSellers] = useState(false);
  const [autoApprove, setAutoApprove] = useState(true);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<{ ok: boolean; error?: string }[] | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    setHistory(loadHistory());
    categoriesService.getAll({ all: true }).then((res) => {
      const d = res.data?.data;
      const list: any[] = Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : [];
      setCategories(list.map((c) => ({ id: c.id, name: c.name, parentId: c.parentId ?? null })));
    }).catch(() => {});
  }, []);

  const saveHistory = (next: HistoryEntry[]) => {
    setHistory(next);
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next.slice(0, 20))); } catch { /* quota */ }
  };


  // Per-row validation errors.
  const rowErrors = useMemo(() => rows.map((r) => {
    const errs: string[] = [];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.seller_email.trim())) errs.push('invalid seller_email');
    else if (sellerIds[r.seller_email.trim().toLowerCase()] === null) errs.push('seller not found');
    if (r.title.trim().length < 3) errs.push('title too short');
    if (r.description.trim().length < 10) errs.push('description too short');
    const cat = categories.find((c) => !c.parentId && c.name.trim().toLowerCase() === r.category.trim().toLowerCase());
    if (!cat) errs.push(`unknown category "${r.category}"`);
    else if (r.subcategory.trim() && !categories.find((c) => c.parentId === cat.id && c.name.trim().toLowerCase() === r.subcategory.trim().toLowerCase())) {
      errs.push(`unknown subcategory "${r.subcategory}"`);
    }
    if (!CONDITIONS[r.condition.trim().toLowerCase()]) errs.push('condition must be new / like new / good / fair / poor');
    const price = Number(r.price);
    if (!Number.isFinite(price) || price <= 0) errs.push('invalid price');
    if (!r.city.trim()) errs.push('city required');
    if (!r.state.trim()) errs.push('state required');
    return errs;
  }), [rows, categories, sellerIds]);

  const validCount = rowErrors.filter((e) => e.length === 0).length;

  const handleFile = async (file: File) => {
    setParseError(null);
    setResults(null);
    setRows([]);
    if (!/\.csv$/i.test(file.name)) {
      setParseError('Please upload a .csv file. (Excel files: use File > Save As > CSV first.)');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setParseError('File is larger than 10MB.');
      return;
    }
    const text = (await file.text()).replace(/^﻿/, '');
    const parsed = parseCsv(text);
    if (parsed.length < 2) {
      setParseError('The file has no data rows.');
      return;
    }
    const header = parsed[0].map((h) => h.trim().toLowerCase());
    const missing = COLUMNS.filter((c) => !header.includes(c));
    if (missing.length > 0) {
      setParseError(`Missing column(s): ${missing.join(', ')}. Download the sample file for the exact headers.`);
      return;
    }
    const data = parsed.slice(1);
    if (data.length > MAX_ROWS) {
      setParseError(`Too many rows (${data.length}). Maximum is ${MAX_ROWS} per file.`);
      return;
    }
    const mapped: Row[] = data.map((r) => {
      const o = {} as Row;
      COLUMNS.forEach((c) => { o[c] = (r[header.indexOf(c)] ?? '').trim(); });
      return o;
    });
    setFileName(file.name);
    setRows(mapped);

    // Resolve seller emails to user ids.
    setCheckingSellers(true);
    const emails = Array.from(new Set(mapped.map((r) => r.seller_email.toLowerCase()).filter(Boolean)));
    const found: Record<string, string | null> = {};
    for (const email of emails) {
      try {
        const res = await usersService.getAll({ search: email, take: 5 });
        const d = res.data?.data;
        const list: any[] = Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : [];
        found[email] = list.find((u) => (u.email || '').toLowerCase() === email)?.id ?? null;
      } catch {
        found[email] = null;
      }
    }
    setSellerIds(found);
    setCheckingSellers(false);
  };

  const runImport = async () => {
    setImporting(true);
    setProgress(0);
    const out: { ok: boolean; error?: string }[] = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (rowErrors[i].length > 0) {
        out.push({ ok: false, error: rowErrors[i].join('; ') });
      } else {
        const cat = categories.find((c) => !c.parentId && c.name.toLowerCase() === r.category.toLowerCase())!;
        const sub = r.subcategory ? categories.find((c) => c.parentId === cat.id && c.name.toLowerCase() === r.subcategory.toLowerCase()) : undefined;
        try {
          await api.post('/admin/products', {
            sellerId: sellerIds[r.seller_email.toLowerCase()],
            categoryId: cat.id,
            subcategoryId: sub?.id,
            title: r.title,
            description: r.description,
            condition: CONDITIONS[r.condition.toLowerCase()],
            price: Number(r.price),
            negotiable: /^(y|yes|true|1)$/i.test(r.negotiable),
            location: { country: 'India', city: r.city, state: r.state },
            status: autoApprove ? 'APPROVED' : 'PENDING',
          });
          out.push({ ok: true });
        } catch (err: any) {
          const d = err?.response?.data;
          out.push({ ok: false, error: (Array.isArray(d?.errors) && d.errors.join('; ')) || d?.message || 'request failed' });
        }
      }
      setProgress(Math.round(((i + 1) / rows.length) * 100));
    }
    setResults(out);
    setImporting(false);

    const report = toCsv([
      [...COLUMNS, 'result', 'error'],
      ...rows.map((r, i) => [...COLUMNS.map((c) => r[c]), out[i].ok ? 'CREATED' : 'FAILED', out[i].error || '']),
    ]);
    const created = out.filter((o) => o.ok).length;
    saveHistory([
      {
        id: `${Date.now()}`,
        name: fileName,
        records: rows.length,
        created,
        failed: rows.length - created,
        date: new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
        report,
      },
      ...history,
    ]);
  };

  const reset = () => {
    setRows([]);
    setFileName('');
    setResults(null);
    setParseError(null);
    setSellerIds({});
    if (fileRef.current) fileRef.current.value = '';
  };

  const step = results ? 4 : rows.length > 0 ? 3 : 1;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box>
        <Typography variant="h5" sx={{ fontWeight: 700, mb: 0.5 }}>Bulk Upload</Typography>
        <Typography variant="body2" color="text.secondary">Dashboard &gt; Listings &gt; Bulk Upload</Typography>
      </Box>

      {/* Stepper */}
      <Box sx={{ display: 'flex', alignItems: 'center', bgcolor: '#fff', p: 3, borderRadius: 2, border: '1px solid #e2e8f0', overflowX: 'auto' }}>
        {[
          { n: 1, t: 'Upload File', d: 'Upload your CSV file' },
          { n: 2, t: 'Validate', d: 'Rows are checked' },
          { n: 3, t: 'Preview Data', d: 'Review & confirm' },
          { n: 4, t: 'Import', d: 'Create listings' },
        ].map((s, i) => (
          <React.Fragment key={s.n}>
            {i > 0 && <Box sx={{ flex: 1, minWidth: 24, height: 2, bgcolor: step >= s.n ? '#2563eb' : '#e2e8f0', mx: 2 }} />}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, opacity: step >= s.n ? 1 : 0.5 }}>
              <Box sx={{ width: 36, height: 36, borderRadius: '50%', bgcolor: step >= s.n ? '#2563eb' : '#f1f5f9', color: step >= s.n ? '#fff' : '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600 }}>{s.n}</Box>
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 700, color: '#1e293b', whiteSpace: 'nowrap' }}>{s.t}</Typography>
                <Typography variant="caption" sx={{ color: '#64748b', whiteSpace: 'nowrap' }}>{s.d}</Typography>
              </Box>
            </Box>
          </React.Fragment>
        ))}
      </Box>

      <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
        {/* Upload area */}
        <Box sx={{ flex: 2, minWidth: 320 }}>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>Upload Your File</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Download the sample file, fill in your data and upload it here.</Typography>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
          />
          <Box
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleFile(f);
            }}
            sx={{
              border: '2px dashed', borderColor: dragOver ? '#2563eb' : '#cbd5e1', borderRadius: 3,
              bgcolor: dragOver ? '#eff6ff' : '#f8fafc', p: 6, display: 'flex', flexDirection: 'column',
              alignItems: 'center', textAlign: 'center', cursor: 'pointer', transition: 'all 0.2s',
              '&:hover': { borderColor: '#2563eb', bgcolor: '#eff6ff' },
            }}
          >
            <CloudUpload sx={{ fontSize: 64, color: '#3b82f6', mb: 2 }} />
            <Typography variant="h6" sx={{ fontWeight: 600, color: '#1e293b', mb: 1 }}>
              {fileName || 'Drag & drop your file here'}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>or</Typography>
            <Button variant="contained" startIcon={<CloudUpload />} sx={{ px: 4, py: 1, borderRadius: 2, textTransform: 'none', bgcolor: '#2563eb', fontWeight: 600 }}>
              Choose File
            </Button>
            <Typography variant="caption" sx={{ color: '#64748b', mt: 4, display: 'block' }}>Supported format: CSV (save Excel sheets as CSV)</Typography>
            <Typography variant="caption" sx={{ color: '#64748b', display: 'block' }}>Maximum file size: 10MB · up to {MAX_ROWS} rows</Typography>
          </Box>
          {parseError && <Alert severity="error" sx={{ mt: 2 }}>{parseError}</Alert>}
        </Box>

        {/* Instructions */}
        <Box sx={{ flex: 1, minWidth: 280 }}>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 3 }}>Instructions</Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {[
              'Download the sample file and fill in your data.',
              'Do not change the column headers.',
              'seller_email must belong to an existing user account.',
              'category / subcategory must match names on the Categories page.',
              'condition: new, like new, good, fair or poor.',
              `Maximum ${MAX_ROWS} records per file. Photos can be added afterwards by editing each listing.`,
            ].map((t, i) => (
              <Box key={i} sx={{ display: 'flex', gap: 2 }}>
                <Typography variant="body2" sx={{ color: '#64748b', fontWeight: 600 }}>{i + 1}.</Typography>
                <Typography variant="body2" sx={{ color: '#334155' }}>{t}</Typography>
              </Box>
            ))}
          </Box>
          <Button
            variant="outlined"
            startIcon={<Download />}
            onClick={() => downloadText('loopo-bulk-listings-sample.csv', SAMPLE_CSV)}
            sx={{ mt: 4, px: 3, py: 1, borderRadius: 2, textTransform: 'none', color: '#2563eb', borderColor: '#bfdbfe', '&:hover': { borderColor: '#2563eb', bgcolor: '#eff6ff' } }}
          >
            Download Sample File
          </Button>
        </Box>
      </Box>

      {/* Preview */}
      {rows.length > 0 && (
        <Card sx={{ p: 2, borderRadius: 2, border: '1px solid #e2e8f0', boxShadow: 'none' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              Preview · {rows.length} rows · {checkingSellers ? 'checking sellers…' : `${validCount} valid, ${rows.length - validCount} with errors`}
            </Typography>
            <FormControlLabel
              control={<Switch checked={autoApprove} onChange={(e) => setAutoApprove(e.target.checked)} />}
              label={<Typography variant="body2">Publish immediately (otherwise send to Pending Approval)</Typography>}
            />
          </Box>
          {importing && <LinearProgress variant="determinate" value={progress} sx={{ mb: 2 }} />}
          {results && (
            <Alert severity={results.every((r) => r.ok) ? 'success' : 'warning'} sx={{ mb: 2 }}>
              Created {results.filter((r) => r.ok).length} of {results.length} listings. The full report is in Upload History below.
            </Alert>
          )}
          <TableContainer sx={{ maxHeight: 420 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>#</TableCell>
                  <TableCell>Seller</TableCell>
                  <TableCell>Title</TableCell>
                  <TableCell>Category</TableCell>
                  <TableCell>Condition</TableCell>
                  <TableCell>Price</TableCell>
                  <TableCell>City</TableCell>
                  <TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((r, i) => {
                  const res = results?.[i];
                  const errs = res ? (res.ok ? [] : [res.error || 'failed']) : rowErrors[i];
                  return (
                    <TableRow key={i}>
                      <TableCell>{i + 1}</TableCell>
                      <TableCell>{r.seller_email}</TableCell>
                      <TableCell>{r.title}</TableCell>
                      <TableCell>{[r.category, r.subcategory].filter(Boolean).join(' › ')}</TableCell>
                      <TableCell>{r.condition}</TableCell>
                      <TableCell>{r.price}</TableCell>
                      <TableCell>{r.city}</TableCell>
                      <TableCell>
                        {res?.ok ? (
                          <Chip size="small" label="Created" sx={{ bgcolor: '#dcfce7', color: '#166534', fontWeight: 600 }} />
                        ) : errs.length === 0 ? (
                          <Chip size="small" label="Ready" sx={{ bgcolor: '#eff6ff', color: '#1d4ed8', fontWeight: 600 }} />
                        ) : (
                          <Tooltip title={errs.join('; ')}>
                            <Chip size="small" label={errs[0]} sx={{ bgcolor: '#fee2e2', color: '#991b1b', fontWeight: 600, maxWidth: 220 }} />
                          </Tooltip>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      {/* Upload History */}
      <Box>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>Upload History</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
          Imports made from this browser. Download returns the per-row result report.
        </Typography>
        <Card sx={{ borderRadius: 2, boxShadow: '0px 2px 10px rgba(0,0,0,0.05)', border: '1px solid #e2e8f0' }}>
          <TableContainer>
            <Table>
              <TableHead sx={{ bgcolor: '#f8fafc' }}>
                <TableRow>
                  {['File Name', 'Records', 'Created', 'Failed', 'Status', 'Uploaded On'].map((h) => (
                    <TableCell key={h} sx={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>{h}</TableCell>
                  ))}
                  <TableCell align="right" sx={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>Action</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {history.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 4, color: 'text.secondary' }}>No imports yet.</TableCell>
                  </TableRow>
                ) : history.map((h) => {
                  const status = h.failed === 0 ? 'Completed' : h.created === 0 ? 'Failed' : 'Partial';
                  return (
                    <TableRow key={h.id} hover>
                      <TableCell><Typography variant="body2" sx={{ fontWeight: 500 }}>{h.name}</Typography></TableCell>
                      <TableCell>{h.records}</TableCell>
                      <TableCell>{h.created}</TableCell>
                      <TableCell>{h.failed}</TableCell>
                      <TableCell>
                        <Chip
                          label={status}
                          size="small"
                          sx={{
                            bgcolor: status === 'Completed' ? '#dcfce7' : status === 'Partial' ? '#fef3c7' : '#fee2e2',
                            color: status === 'Completed' ? '#166534' : status === 'Partial' ? '#92400e' : '#991b1b',
                            fontWeight: 600, fontSize: '0.7rem', borderRadius: 1,
                          }}
                        />
                      </TableCell>
                      <TableCell>{h.date}</TableCell>
                      <TableCell align="right">
                        <Tooltip title="Download result report">
                          <IconButton size="small" color="primary" onClick={() => downloadText(h.name.replace(/\.csv$/i, '') + '-result.csv', h.report)}>
                            <Download sx={{ fontSize: 20 }} />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Remove from history">
                          <IconButton size="small" onClick={() => saveHistory(history.filter((x) => x.id !== h.id))}>
                            <DeleteOutline sx={{ fontSize: 20 }} />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      </Box>

      {/* Tips */}
      <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
        {[
          { icon: <DescriptionOutlined sx={{ color: '#2563eb' }} />, bg: '#eff6ff', t: 'Use the sample file', d: 'Download our sample file and use the same format.' },
          { icon: <AssignmentTurnedIn sx={{ color: '#2563eb' }} />, bg: '#eff6ff', t: 'Check your data', d: 'Every row is validated before anything is imported.' },
          { icon: <CheckCircle sx={{ color: '#10b981' }} />, bg: '#ecfdf5', t: 'Review the report', d: 'Failed rows are listed with the reason in the result report.' },
        ].map((c) => (
          <Card key={c.t} sx={{ flex: 1, minWidth: 250, p: 2, display: 'flex', alignItems: 'flex-start', gap: 2, borderRadius: 2, boxShadow: 'none', border: '1px solid #e2e8f0' }}>
            <Box sx={{ p: 1, borderRadius: 1.5, bgcolor: c.bg }}>{c.icon}</Box>
            <Box>
              <Typography variant="body2" sx={{ fontWeight: 700, color: '#1e293b', mb: 0.5 }}>{c.t}</Typography>
              <Typography variant="caption" sx={{ color: '#64748b', lineHeight: 1.5, display: 'block' }}>{c.d}</Typography>
            </Box>
          </Card>
        ))}
      </Box>

      {/* Footer */}
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2 }}>
        <Button variant="outlined" onClick={reset} disabled={importing} sx={{ borderRadius: 2, textTransform: 'none', borderColor: '#e2e8f0', color: '#64748b', px: 3 }}>
          {results ? 'Upload another file' : 'Cancel'}
        </Button>
        <Button
          variant="contained"
          endIcon={<PlayArrow />}
          onClick={runImport}
          disabled={importing || checkingSellers || rows.length === 0 || validCount === 0 || !!results}
          sx={{ borderRadius: 2, textTransform: 'none', bgcolor: '#2563eb', px: 4 }}
        >
          {importing ? `Importing… ${progress}%` : `Import ${validCount} valid row${validCount === 1 ? '' : 's'}`}
        </Button>
      </Box>
    </Box>
  );
}
