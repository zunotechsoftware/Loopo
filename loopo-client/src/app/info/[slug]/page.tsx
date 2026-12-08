'use client';

import React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import MainLayout from '@/components/layout/MainLayout';
import { ArrowLeft } from 'lucide-react';
import { ROUTES } from '@/routes/routes';
import { INFO_PAGES } from '@/content/infoPages';

/** Static company / legal pages linked from the footer (About, Terms, …).
 * The footer links used to only switch an in-memory tab, so none of them
 * went anywhere. */
export default function InfoPage() {
  const params = useParams<{ slug: string }>();
  const page = INFO_PAGES[params?.slug ?? ''];

  return (
    <MainLayout>
      <div className="max-w-3xl mx-auto space-y-6 animate-in fade-in duration-200">
        <Link
          href={ROUTES.HOME}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-emerald-600"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Home
        </Link>
        {!page ? (
          <div className="bg-white p-10 rounded-3xl border border-slate-100 text-center">
            <h1 className="text-xl font-black text-slate-900">Page not found</h1>
          </div>
        ) : (
          <article className="bg-white p-6 md:p-10 rounded-3xl border border-slate-100 shadow-sm space-y-6">
            <header className="space-y-2">
              <h1 className="text-2xl md:text-3xl font-black text-slate-900">{page.title}</h1>
              {page.updated && <p className="text-xs text-slate-400 font-medium">Last updated: {page.updated}</p>}
              <p className="text-sm text-slate-600 leading-relaxed">{page.intro}</p>
            </header>
            {page.sections.map((s) => (
              <section key={s.heading} className="space-y-2">
                <h2 className="text-base font-extrabold text-slate-900">{s.heading}</h2>
                {s.body.map((p, i) => (
                  <p key={i} className="text-sm text-slate-600 leading-relaxed">{p}</p>
                ))}
              </section>
            ))}
            {page.cta && (
              <Link
                href={page.cta.href}
                className="inline-block bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm px-6 py-3 rounded-2xl"
              >
                {page.cta.label}
              </Link>
            )}
          </article>
        )}
      </div>
    </MainLayout>
  );
}
