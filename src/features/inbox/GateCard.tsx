import { useEffect, useState } from 'react';
import { Check, Clock, Folder, Send, Terminal, X } from 'lucide-react';
import type { Gate, ResolveGateInput } from '../../types';
import { formatRelativeTime, formatRemainingTtl, RISK_META } from '../../lib/status';

interface GateCardProps {
  gate: Gate;
  focused: boolean;
  onResolve: (id: string, input: ResolveGateInput) => Promise<unknown>;
}

export function GateCard({ gate, focused, onResolve }: GateCardProps) {
  const [reply, setReply] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const riskMeta = RISK_META[gate.risk] || RISK_META.medium;
  const ttlTotalMs = Math.max(1000, gate.ttl_seconds * 1000);
  const ttlRemainingMs = Math.max(0, Date.parse(gate.expires_at) - nowMs);
  const ttlPct = Math.min(100, Math.max(0, Math.round((ttlRemainingMs / ttlTotalMs) * 100)));

  async function submitDecision(input: ResolveGateInput) {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onResolve(gate.id, input);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <article
      className={`overflow-hidden rounded-xl border bg-white shadow-xs transition-colors dark:bg-slate-900 ${
        focused
          ? 'border-indigo-500 ring-2 ring-indigo-500/20'
          : gate.risk === 'critical'
            ? 'border-rose-300 dark:border-rose-800'
            : gate.risk === 'high'
              ? 'border-amber-300 dark:border-amber-800'
              : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      {/* TTL Progress Bar */}
      <div className="h-1 w-full bg-slate-100 dark:bg-slate-800">
        <div
          style={{ width: `${ttlPct}%` }}
          className={`h-full transition-all duration-1000 ${
            ttlPct < 20 ? 'bg-rose-500' : ttlPct < 50 ? 'bg-amber-500' : 'bg-indigo-500'
          }`}
        />
      </div>

      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${riskMeta.badgeClass}`}
          >
            {riskMeta.label} Risk
          </span>

          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            {gate.agent}
          </span>

          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            #{gate.channel}
          </span>

          <span className="font-mono text-[11px] text-slate-400">
            step {gate.step} · {gate.type}
          </span>

          <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <Clock className="h-3 w-3" />
            {formatRemainingTtl(gate.expires_at, nowMs)} · {formatRelativeTime(gate.created_at, nowMs)}
          </span>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{gate.title}</h3>
          {gate.prompt && gate.prompt !== gate.title && (
            <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {gate.prompt}
            </p>
          )}
        </div>

        {gate.command && (
          <div className="rounded-lg border border-slate-200 bg-slate-950 p-3 text-xs text-slate-100 dark:border-slate-800">
            <div className="mb-1 flex items-center gap-1.5 text-[11px] text-slate-400">
              <Terminal className="h-3 w-3" />
              <span>Command</span>
              {gate.cwd && (
                <span className="ml-auto inline-flex items-center gap-1 font-mono">
                  <Folder className="h-3 w-3" />
                  {gate.cwd}
                </span>
              )}
            </div>
            <pre className="overflow-x-auto font-mono text-emerald-300">{gate.command}</pre>
          </div>
        )}

        {/* Choice Pills */}
        {gate.type === 'choice' && gate.options && gate.options.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {gate.options.map((opt) => (
              <button
                key={opt}
                type="button"
                disabled={submitting}
                onClick={() => void submitDecision({ decision: 'replied', reply: opt })}
                className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 cursor-pointer"
              >
                {opt}
              </button>
            ))}
          </div>
        )}

        {/* Quick Reply & Primary Actions */}
        <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
          <div className="flex flex-1 items-center gap-1.5">
            <input
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && reply.trim()) {
                  e.preventDefault();
                  void submitDecision({
                    decision: gate.type === 'input' ? 'replied' : 'approved',
                    reply: reply.trim(),
                  });
                }
              }}
              placeholder={
                gate.type === 'input'
                  ? 'Type your answer and press Enter...'
                  : 'Optional note or rejection reason...'
              }
              className="h-9 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            {gate.type === 'input' && (
              <button
                type="button"
                disabled={submitting || !reply.trim()}
                onClick={() =>
                  void submitDecision({ decision: 'replied', reply: reply.trim() })
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                Send
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() =>
                void submitDecision({
                  decision: 'rejected',
                  reply: reply.trim() || undefined,
                })
              }
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 sm:flex-none dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              Reject
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() =>
                void submitDecision({
                  decision: 'approved',
                  reply: reply.trim() || undefined,
                })
              }
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 sm:flex-none cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              Approve
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
