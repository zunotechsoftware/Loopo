'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import MainLayout from '@/components/layout/MainLayout';
import ProtectedRoute from '@/routes/ProtectedRoute';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { ROUTES } from '@/routes/routes';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { showToast } from '@/redux/slices/uiSlice';
import { authApi } from '@/services/authApi';

const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#_])[A-Za-z\d@$!%*?&#_]{8,}$/;

export default function SecuritySettingsPage() {
  const dispatch = useAppDispatch();
  const email = useAppSelector((state) => state.auth.user?.email);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!PASSWORD_RULE.test(newPassword)) {
      setError('New password needs 8+ characters with uppercase, lowercase, number and symbol (@$!%*?&#_).');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setSaving(true);
    const res = await authApi.changePassword(currentPassword, newPassword);
    if (!res.success) {
      setError(res.error || 'Could not change password');
      setSaving(false);
      return;
    }
    // The change signs out every session, so get fresh tokens for this one.
    if (email) await authApi.login({ email, password: newPassword });
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setSaving(false);
    dispatch(showToast('Password changed successfully'));
  };

  const fields = [
    { label: 'Current Password', value: currentPassword, set: setCurrentPassword, autoComplete: 'current-password' },
    { label: 'New Password', value: newPassword, set: setNewPassword, autoComplete: 'new-password' },
    { label: 'Confirm New Password', value: confirmPassword, set: setConfirmPassword, autoComplete: 'new-password' },
  ];

  return (
    <ProtectedRoute>
      <MainLayout>
        <div className="space-y-6 max-w-xl mx-auto animate-in fade-in duration-200">
          <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-3">
            <Link
              href={ROUTES.SETTINGS}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-emerald-600 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Settings</span>
            </Link>

            <h1 className="text-xl font-black text-slate-900">Password & Security</h1>
            <p className="text-xs text-slate-500 font-medium">Changing your password signs you out on other devices.</p>
          </div>

          <form onSubmit={handleSubmit} className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-600 text-xs font-semibold p-3 rounded-2xl">
                {error}
              </div>
            )}

            {fields.map((field) => (
              <label key={field.label} className="block space-y-1">
                <span className="text-xs font-bold text-slate-700">{field.label}</span>
                <input
                  type="password"
                  required
                  autoComplete={field.autoComplete}
                  value={field.value}
                  onChange={(e) => field.set(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:border-emerald-500"
                />
              </label>
            ))}

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Change Password'}
            </button>
          </form>
        </div>
      </MainLayout>
    </ProtectedRoute>
  );
}
