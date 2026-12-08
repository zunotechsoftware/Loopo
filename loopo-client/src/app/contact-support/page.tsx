'use client';

import React, { useCallback, useEffect, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import ProtectedRoute from '@/routes/ProtectedRoute';
import { MessageSquare, Send, ArrowLeft, CheckCircle2, Loader2, Inbox, ChevronRight } from 'lucide-react';
import { useAppDispatch } from '@/redux/hooks';
import { showToast } from '@/redux/slices/uiSlice';
import { ROUTES } from '@/routes/routes';
import Link from 'next/link';
import {
  supportApi,
  SupportTicketSummary,
  SupportTicketDetail,
  TICKET_STATUS_LABEL,
} from '@/services/supportApi';

const CATEGORIES = ['General', 'Account', 'Listing', 'Payment', 'Verification', 'Safety', 'Other'];

const STATUS_STYLE: Record<string, string> = {
  OPEN: 'bg-blue-50 text-blue-700',
  IN_PROGRESS: 'bg-amber-50 text-amber-700',
  WAITING_FOR_USER: 'bg-purple-50 text-purple-700',
  RESOLVED: 'bg-emerald-50 text-emerald-700',
  CLOSED: 'bg-slate-100 text-slate-500',
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/**
 * Contact Support. This form used to only flip local state and show a
 * random fake ticket number - nothing was ever sent, so tickets never
 * reached the admin portal and the user could never see them again. It now
 * creates real tickets (POST /support/tickets), lists the user's own tickets,
 * and shows the conversation with the support team, including replies.
 */
export default function ContactSupportPage() {
  const dispatch = useAppDispatch();
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('General');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<SupportTicketDetail | null>(null);

  const [tickets, setTickets] = useState<SupportTicketSummary[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [openTicket, setOpenTicket] = useState<SupportTicketDetail | null>(null);
  const [loadingTicket, setLoadingTicket] = useState(false);
  const [reply, setReply] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const loadTickets = useCallback(async () => {
    setLoadingTickets(true);
    const res = await supportApi.getMyTickets();
    if (res.success && Array.isArray(res.data)) setTickets(res.data);
    setLoadingTickets(false);
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (subject.trim().length < 3) {
      dispatch(showToast('Subject must be at least 3 characters'));
      return;
    }
    if (message.trim().length < 5) {
      dispatch(showToast('Please describe your issue in a bit more detail'));
      return;
    }
    setSubmitting(true);
    const res = await supportApi.createTicket({ subject: subject.trim(), message: message.trim(), category });
    setSubmitting(false);
    if (res.success && res.data) {
      setCreated(res.data);
      setSubject('');
      setMessage('');
      dispatch(showToast('Support ticket created successfully!'));
      loadTickets();
    } else {
      dispatch(showToast(res.error || 'Could not create ticket. Please try again.'));
    }
  };

  const viewTicket = async (id: string) => {
    setLoadingTicket(true);
    const res = await supportApi.getTicket(id);
    setLoadingTicket(false);
    if (res.success && res.data) setOpenTicket(res.data);
    else dispatch(showToast(res.error || 'Could not load ticket'));
  };

  const sendReply = async () => {
    if (!openTicket || !reply.trim()) return;
    setSendingReply(true);
    const res = await supportApi.reply(openTicket.id, reply.trim());
    setSendingReply(false);
    if (res.success) {
      setReply('');
      await viewTicket(openTicket.id);
      loadTickets();
    } else {
      dispatch(showToast(res.error || 'Could not send reply'));
    }
  };

  return (
    <ProtectedRoute>
      <MainLayout>
        <div className="space-y-6 max-w-2xl mx-auto animate-in fade-in duration-200">
          <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-3">
            <Link
              href={ROUTES.HELP}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-emerald-600 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Help</span>
            </Link>

            <h1 className="text-xl font-black text-slate-900">Contact Support Team</h1>
            <p className="text-xs text-slate-500 font-medium">
              Open a ticket and our team will reply here. You can follow up on any ticket below.
            </p>
          </div>

          {openTicket ? (
            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
              <button
                onClick={() => setOpenTicket(null)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-emerald-600"
              >
                <ArrowLeft className="w-4 h-4" /> All tickets
              </button>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold text-slate-400">{openTicket.ticketNumber} · {openTicket.category}</div>
                  <h2 className="text-base font-black text-slate-900">{openTicket.subject}</h2>
                </div>
                <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0 ${STATUS_STYLE[openTicket.status] || ''}`}>
                  {TICKET_STATUS_LABEL[openTicket.status] || openTicket.status}
                </span>
              </div>
              <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                {openTicket.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3 rounded-2xl text-xs ${
                      m.senderType === 'USER' ? 'bg-emerald-50 ml-8' : 'bg-slate-50 mr-8 border border-slate-100'
                    }`}
                  >
                    <div className="flex justify-between gap-2 mb-1">
                      <span className="font-bold text-slate-800">
                        {m.senderType === 'USER' ? 'You' : `${m.senderName} (Support)`}
                      </span>
                      <span className="text-[10px] text-slate-400">{formatDate(m.createdAt)}</span>
                    </div>
                    <p className="text-slate-700 whitespace-pre-wrap">{m.message}</p>
                  </div>
                ))}
              </div>
              {openTicket.status !== 'CLOSED' ? (
                <div className="flex gap-2">
                  <textarea
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder="Write a reply…"
                    className="flex-1 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none h-16 resize-none"
                  />
                  <button
                    onClick={sendReply}
                    disabled={sendingReply || !reply.trim()}
                    className="px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl"
                  >
                    {sendingReply ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </button>
                </div>
              ) : (
                <p className="text-xs text-slate-400 text-center">This ticket is closed. Open a new ticket if you still need help.</p>
              )}
            </div>
          ) : (
            <>
              {created ? (
                <div className="bg-white p-8 rounded-3xl border border-slate-100 text-center space-y-3">
                  <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                  <h2 className="text-lg font-black text-slate-900">Support Ticket Submitted</h2>
                  <p className="text-xs text-slate-500 font-medium">
                    Ticket {created.ticketNumber} has been created. You&apos;ll see our reply in your tickets below.
                  </p>
                  <button
                    onClick={() => setCreated(null)}
                    className="text-xs font-bold text-emerald-600 hover:underline"
                  >
                    Open another ticket
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-xs font-bold text-slate-700">Subject *</label>
                      <input
                        type="text"
                        required
                        maxLength={200}
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="e.g. Issue with payment or listing"
                        className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">Category</label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none"
                      >
                        {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Message Details *</label>
                    <textarea
                      required
                      maxLength={5000}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Provide detailed information regarding your inquiry..."
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none h-28 resize-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs rounded-xl shadow-md flex items-center justify-center gap-2"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>{submitting ? 'Submitting…' : 'Submit Ticket'}</span>
                  </button>
                </form>
              )}

              <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-3">
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-emerald-600" /> My Tickets
                </h2>
                {loadingTickets || loadingTicket ? (
                  <div className="flex items-center gap-2 text-xs text-slate-500 py-4">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading…
                  </div>
                ) : tickets.length === 0 ? (
                  <div className="text-center py-6 text-xs text-slate-400 space-y-2">
                    <Inbox className="w-8 h-8 mx-auto" />
                    <p>You haven&apos;t opened any support tickets yet.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {tickets.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => viewTicket(t.id)}
                        className="w-full flex items-center justify-between gap-3 py-3 text-left hover:bg-slate-50 rounded-xl px-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 truncate">{t.subject}</div>
                          <div className="text-[10px] text-slate-400">
                            {t.ticketNumber} · Updated {formatDate(t.lastReplyAt)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${STATUS_STYLE[t.status] || ''}`}>
                            {TICKET_STATUS_LABEL[t.status] || t.status}
                          </span>
                          <ChevronRight className="w-4 h-4 text-slate-300" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </MainLayout>
    </ProtectedRoute>
  );
}
