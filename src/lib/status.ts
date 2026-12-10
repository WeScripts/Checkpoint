import type { GateRisk, GateStatus } from '../types';

export const RISK_META: Record<GateRisk, { label: string; badgeClass: string; order: number }> = {
  critical: {
    label: 'Critical',
    badgeClass:
      'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800',
    order: 0,
  },
  high: {
    label: 'High',
    badgeClass:
      'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800',
    order: 1,
  },
  medium: {
    label: 'Medium',
    badgeClass:
      'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
    order: 2,
  },
  low: {
    label: 'Low',
    badgeClass:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    order: 3,
  },
};

export const GATE_STATUS_META: Record<GateStatus, { label: string; badgeClass: string }> = {
  pending: {
    label: 'Pending',
    badgeClass:
      'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800',
  },
  approved: {
    label: 'Approved',
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  },
  rejected: {
    label: 'Rejected',
    badgeClass:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  },
  replied: {
    label: 'Replied',
    badgeClass:
      'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
  },
  expired: {
    label: 'Expired',
    badgeClass:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  },
  canceled: {
    label: 'Canceled',
    badgeClass:
      'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
  },
};

export function formatRemainingTtl(expiresAtIso: string, nowMs = Date.now()): string {
  const remainingSec = Math.max(0, Math.floor((Date.parse(expiresAtIso) - nowMs) / 1000));
  if (remainingSec <= 0) return 'Expired';
  if (remainingSec < 60) return `${remainingSec}s left`;
  const min = Math.floor(remainingSec / 60);
  const sec = remainingSec % 60;
  return `${min}m ${sec.toString().padStart(2, '0')}s left`;
}

export function formatRelativeTime(iso: string, nowMs = Date.now()): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}
