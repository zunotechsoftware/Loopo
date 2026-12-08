'use client';

import React, { createContext, useContext, useMemo, useState } from 'react';

export interface DateRange {
  start: Date;
  end: Date;
  /** Preset key, or 'custom'. */
  preset: string;
}

export const DATE_PRESETS: { key: string; label: string; days?: number }[] = [
  { key: 'today', label: 'Today', days: 0 },
  { key: '7d', label: 'Last 7 days', days: 7 },
  { key: '30d', label: 'Last 30 days', days: 30 },
  { key: '90d', label: 'Last 90 days', days: 90 },
  { key: '365d', label: 'Last 12 months', days: 365 },
];

export function rangeForPreset(key: string): DateRange {
  const p = DATE_PRESETS.find((x) => x.key === key) ?? DATE_PRESETS[1];
  const end = new Date();
  end.setHours(23, 59, 59, 999);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (p.days) start.setDate(start.getDate() - (p.days - 1));
  return { start, end, preset: p.key };
}

interface Ctx {
  range: DateRange;
  setRange: (r: DateRange) => void;
}

const DateRangeContext = createContext<Ctx | null>(null);

/** Global date range picked in the admin header. The header used to show a
 * hardcoded "May 12, 2024 - May 18, 2024" label that did nothing. */
export function DateRangeProvider({ children }: { children: React.ReactNode }) {
  const [range, setRange] = useState<DateRange>(() => rangeForPreset('7d'));
  const value = useMemo(() => ({ range, setRange }), [range]);
  return <DateRangeContext.Provider value={value}>{children}</DateRangeContext.Provider>;
}

export function useDateRange(): Ctx {
  const ctx = useContext(DateRangeContext);
  if (!ctx) throw new Error('useDateRange must be used inside DateRangeProvider');
  return ctx;
}

export function formatRange(r: DateRange): string {
  const fmt = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  return r.preset === 'today' ? fmt(r.start) : `${fmt(r.start)} - ${fmt(r.end)}`;
}

/** Query params the analytics endpoints accept. */
export function rangeParams(r: DateRange) {
  return { startDate: r.start.toISOString(), endDate: r.end.toISOString() };
}
