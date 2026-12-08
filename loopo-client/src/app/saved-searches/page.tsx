'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import MainLayout from '@/components/layout/MainLayout';
import ProtectedRoute from '@/routes/ProtectedRoute';
import { Bookmark, Bell, Trash2, ExternalLink, Loader2 } from 'lucide-react';
import { ROUTES } from '@/routes/routes';
import { useAppDispatch } from '@/redux/hooks';
import { showToast } from '@/redux/slices/uiSlice';
import { savedSearchesApi, SavedSearch } from '@/services/savedSearchesApi';

function timeAgo(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return '1 day ago';
  if (days < 7) return `${days} days ago`;
  const weeks = Math.floor(days / 7);
  return weeks === 1 ? '1 week ago' : `${weeks} weeks ago`;
}

/** Real saved searches (GET/PATCH/DELETE /saved-searches). This page used to
 * show three hardcoded example searches and only changed local state. */
export default function SavedSearchesPage() {
  const dispatch = useAppDispatch();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<SavedSearch[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await savedSearchesApi.list();
    if (res.success && Array.isArray(res.data)) setRows(res.data);
    else dispatch(showToast(res.error || 'Could not load saved searches'));
    setLoading(false);
  }, [dispatch]);

  useEffect(() => {
    load();
  }, [load]);

  const savedSearches = rows.map((r) => ({
    id: r.id,
    query: r.query,
    category: r.category?.name || '',
    location: r.city || 'Anywhere',
    notifications: r.notificationsEnabled,
    date: timeAgo(r.createdAt),
  }));

  const toggleNotif = async (id: string) => {
    const row = rows.find((r) => r.id === id);
    if (!row) return;
    const res = await savedSearchesApi.setNotifications(id, !row.notificationsEnabled);
    if (res.success) {
      setRows((prev) => prev.map((r) => (r.id === id ? { ...r, notificationsEnabled: !r.notificationsEnabled } : r)));
      dispatch(showToast('Updated notification preferences'));
    } else {
      dispatch(showToast(res.error || 'Could not update alerts'));
    }
  };

  const removeSearch = async (id: string) => {
    const res = await savedSearchesApi.remove(id);
    if (res.success) {
      setRows((prev) => prev.filter((r) => r.id !== id));
      dispatch(showToast('Removed saved search'));
    } else {
      dispatch(showToast(res.error || 'Could not remove saved search'));
    }
  };

  return (
    <ProtectedRoute>
      <MainLayout>
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                <Bookmark className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-2xl font-black text-slate-900">Saved Searches</h1>
                <p className="text-xs text-slate-500 font-medium">Get notified when new listings match your saved filters.</p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {loading ? (
              <div className="bg-white rounded-3xl p-12 flex items-center justify-center gap-2 border border-slate-100 text-slate-400 text-sm">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading…
              </div>
            ) : savedSearches.length === 0 ? (
              <div className="bg-white rounded-3xl p-12 text-center border border-slate-100 text-slate-400 font-medium text-sm space-y-2">
                <p>No saved searches yet.</p>
                <p className="text-xs">Run a search and tap &quot;Save search&quot; to get alerts for new matching listings.</p>
              </div>
            ) : (
              savedSearches.map((item) => (
                <div
                  key={item.id}
                  className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-slate-200 transition-all"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-extrabold text-slate-900 text-sm">&quot;{item.query}&quot;</h3>
                      {item.category && (
                        <span className="text-[10px] font-bold bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full">
                          {item.category}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-400 font-medium">
                      Location: {item.location} • Saved {item.date}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => toggleNotif(item.id)}
                      className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                        item.notifications
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span>{item.notifications ? 'Alerts ON' : 'Alerts OFF'}</span>
                    </button>

                    <Link
                      href={`${ROUTES.SEARCH}?q=${encodeURIComponent(item.query)}${item.category ? `&category=${encodeURIComponent(item.category)}` : ''}`}
                      className="p-2 text-slate-600 hover:bg-slate-100 rounded-xl"
                      title="Run Search"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </Link>

                    <button
                      onClick={() => removeSearch(item.id)}
                      className="p-2 text-red-500 hover:bg-red-50 rounded-xl"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </MainLayout>
    </ProtectedRoute>
  );
}
