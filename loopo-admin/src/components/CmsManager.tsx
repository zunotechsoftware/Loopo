'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box, Card, Typography, Button, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Chip, IconButton, Dialog, DialogTitle, DialogContent, DialogActions, TextField, Switch,
  FormControlLabel, Alert, CircularProgress, InputAdornment, Tooltip,
} from '@mui/material';
import { Add, Edit, DeleteOutline, Search } from '@mui/icons-material';
import { cmsService } from '@/services/admin.service';

interface CmsPage {
  id: string;
  title: string;
  slug: string;
  content: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  isPublished: boolean;
  publishedAt?: string | null;
  updatedAt: string;
}

const BLOG_PREFIX = 'blog-';

const slugify = (v: string) =>
  v.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');

const emptyForm = { title: '', slug: '', content: '', seoTitle: '', seoDescription: '', isPublished: false };

/**
 * CMS Pages and Blog. The sidebar linked to /cms and /blog but neither page
 * existed (404). Both are backed by the existing /admin/pages API; blog posts
 * are CMS pages whose slug starts with "blog-".
 */
export default function CmsManager({ mode }: { mode: 'pages' | 'blog' }) {
  const isBlog = mode === 'blog';
  const noun = isBlog ? 'Post' : 'Page';
  const [rows, setRows] = useState<CmsPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CmsPage | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [slugTouched, setSlugTouched] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await cmsService.getAll();
      const d = res.data?.data;
      const list: CmsPage[] = Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : [];
      setRows(list.filter((p) => (isBlog ? p.slug.startsWith(BLOG_PREFIX) : !p.slug.startsWith(BLOG_PREFIX))));
    } catch (e: any) {
      setError(e?.response?.status === 403 ? 'You do not have permission to manage content.' : 'Could not load content. Is the backend reachable?');
    } finally {
      setLoading(false);
    }
  }, [isBlog]);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? rows.filter((r) => r.title.toLowerCase().includes(q) || r.slug.includes(q)) : rows;
  }, [rows, search]);

  const openNew = () => {
    setEditing(null);
    setForm({ ...emptyForm, slug: isBlog ? BLOG_PREFIX : '' });
    setSlugTouched(false);
    setFieldErrors({});
    setSaveError(null);
    setOpen(true);
  };

  const openEdit = (p: CmsPage) => {
    setEditing(p);
    setForm({
      title: p.title, slug: p.slug, content: p.content, seoTitle: p.seoTitle || '',
      seoDescription: p.seoDescription || '', isPublished: p.isPublished,
    });
    setSlugTouched(true);
    setFieldErrors({});
    setSaveError(null);
    setOpen(true);
  };

  const onTitle = (title: string) => {
    setForm((f) => ({
      ...f,
      title,
      slug: slugTouched ? f.slug : (isBlog ? BLOG_PREFIX : '') + slugify(title),
    }));
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (form.title.trim().length < 3) e.title = 'Title must be at least 3 characters';
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug)) e.slug = 'Use lowercase letters, numbers and hyphens';
    else if (isBlog && !form.slug.startsWith(BLOG_PREFIX)) e.slug = `Blog slugs must start with "${BLOG_PREFIX}"`;
    else if (!isBlog && form.slug.startsWith(BLOG_PREFIX)) e.slug = `"${BLOG_PREFIX}" is reserved for blog posts`;
    else if (rows.some((r) => r.slug === form.slug && r.id !== editing?.id)) e.slug = 'This slug is already used';
    if (form.content.trim().length < 10) e.content = 'Content must be at least 10 characters';
    if (form.seoDescription.length > 160) e.seoDescription = 'Keep it under 160 characters';
    setFieldErrors(e);
    return Object.keys(e).length === 0;
  };

  const save = async () => {
    if (!validate()) return;
    setSaving(true);
    setSaveError(null);
    const payload = {
      title: form.title.trim(),
      slug: form.slug,
      content: form.content,
      seoTitle: form.seoTitle.trim() || undefined,
      seoDescription: form.seoDescription.trim() || undefined,
      isPublished: form.isPublished,
    };
    try {
      if (editing) await cmsService.update(editing.id, payload);
      else await cmsService.create(payload);
      setOpen(false);
      load();
    } catch (e: any) {
      const d = e?.response?.data;
      setSaveError((Array.isArray(d?.errors) && d.errors.join('. ')) || d?.message || `Could not save ${noun.toLowerCase()}`);
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (p: CmsPage) => {
    try {
      await cmsService.update(p.id, {
        title: p.title, slug: p.slug, content: p.content,
        seoTitle: p.seoTitle || undefined, seoDescription: p.seoDescription || undefined,
        isPublished: !p.isPublished,
      });
      load();
    } catch {
      setError('Could not change publish status.');
    }
  };

  const remove = async (p: CmsPage) => {
    if (!window.confirm(`Delete "${p.title}"? This cannot be undone.`)) return;
    try {
      await cmsService.delete(p.id);
      load();
    } catch {
      setError(`Could not delete ${noun.toLowerCase()}.`);
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700, mb: 0.5 }}>{isBlog ? 'Blog' : 'CMS Pages'}</Typography>
          <Typography variant="body2" color="text.secondary">
            {isBlog ? 'Write and publish blog posts.' : 'Manage static pages such as About, Terms and Privacy.'}
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<Add />} onClick={openNew} sx={{ textTransform: 'none', borderRadius: 2 }}>
          New {noun}
        </Button>
      </Box>

      <Card sx={{ p: 2, borderRadius: 2, border: '1px solid #e2e8f0', boxShadow: 'none' }}>
        <TextField
          size="small" fullWidth placeholder={`Search ${isBlog ? 'posts' : 'pages'} by title or slug`}
          value={search} onChange={(e) => setSearch(e.target.value)} sx={{ mb: 2 }}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> } }}
        />
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Title</TableCell>
                <TableCell>Slug</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Last updated</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4 }}><CircularProgress size={28} /></TableCell></TableRow>
              ) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                  {rows.length === 0 ? `No ${isBlog ? 'posts' : 'pages'} yet.` : 'Nothing matches your search.'}
                </TableCell></TableRow>
              ) : filtered.map((p) => (
                <TableRow key={p.id} hover>
                  <TableCell sx={{ fontWeight: 600 }}>{p.title}</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>/{p.slug}</TableCell>
                  <TableCell>
                    <Chip
                      size="small" label={p.isPublished ? 'Published' : 'Draft'} onClick={() => togglePublish(p)}
                      sx={{ fontWeight: 600, bgcolor: p.isPublished ? '#dcfce7' : '#f1f5f9', color: p.isPublished ? '#166534' : '#475569' }}
                    />
                  </TableCell>
                  <TableCell>{new Date(p.updatedAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</TableCell>
                  <TableCell align="right">
                    <Tooltip title="Edit"><IconButton size="small" onClick={() => openEdit(p)}><Edit fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title="Delete"><IconButton size="small" onClick={() => remove(p)}><DeleteOutline fontSize="small" color="error" /></IconButton></Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      <Dialog open={open} onClose={() => !saving && setOpen(false)} fullWidth maxWidth="md">
        <DialogTitle sx={{ fontWeight: 700 }}>{editing ? `Edit ${noun}` : `New ${noun}`}</DialogTitle>
        <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {saveError && <Alert severity="error">{saveError}</Alert>}
          <TextField label="Title" required size="small" value={form.title} onChange={(e) => onTitle(e.target.value)}
            error={!!fieldErrors.title} helperText={fieldErrors.title} />
          <TextField label="Slug" required size="small" value={form.slug}
            onChange={(e) => { setSlugTouched(true); setForm({ ...form, slug: e.target.value.toLowerCase() }); }}
            error={!!fieldErrors.slug} helperText={fieldErrors.slug || 'Used in the page URL'} />
          <TextField label="Content" required multiline minRows={10} value={form.content}
            onChange={(e) => setForm({ ...form, content: e.target.value })}
            error={!!fieldErrors.content} helperText={fieldErrors.content || 'Markdown or HTML'} />
          <TextField label="SEO title" size="small" value={form.seoTitle} onChange={(e) => setForm({ ...form, seoTitle: e.target.value })} />
          <TextField label="SEO description" size="small" multiline minRows={2} value={form.seoDescription}
            onChange={(e) => setForm({ ...form, seoDescription: e.target.value })}
            error={!!fieldErrors.seoDescription} helperText={fieldErrors.seoDescription || `${form.seoDescription.length}/160`} />
          <FormControlLabel control={<Switch checked={form.isPublished} onChange={(e) => setForm({ ...form, isPublished: e.target.checked })} />} label="Published" />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} disabled={saving} sx={{ textTransform: 'none' }}>Cancel</Button>
          <Button variant="contained" onClick={save} disabled={saving} sx={{ textTransform: 'none' }}>
            {saving ? 'Saving…' : editing ? 'Save changes' : `Create ${noun.toLowerCase()}`}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
