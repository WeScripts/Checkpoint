import { useMemo, useState } from 'react';
import { Download, FileText, Search } from 'lucide-react';
import type { Gate } from '../../types';
import { buildGatesMarkdown, triggerDownload } from '../../lib/gateClient';
import { formatRelativeTime, GATE_STATUS_META, RISK_META } from '../../lib/status';

export function GateHistoryPanel({ gates }: { gates: Gate[] }) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return gates;
    return gates.filter((g) =>
      `${g.title} ${g.agent} ${g.channel} ${g.status} ${g.reply || ''}`.toLowerCase().includes(q)
    );
  }, [gates, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Gate Audit History ({filtered.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Complete record of approved, rejected, replied, expired, and canceled gates.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                'checkpoint-audit.md',
                buildGatesMarkdown(filtered),
                'text/markdown;charset=utf-8'
              )
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" />
            Export MD
          </button>
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                'checkpoint-audit.json',
                JSON.stringify(filtered, null, 2),
                'application/json'
              )
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
        </div>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter history by agent, #channel, decision, or reply..."
          className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-8 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No resolved gates yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Risk</th>
                  <th className="px-4 py-2.5 font-medium">Agent / Channel</th>
                  <th className="px-4 py-2.5 font-medium">Gate & Reply</th>
                  <th className="px-4 py-2.5 font-medium">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filtered.map((g) => {
                  const statusMeta = GATE_STATUS_META[g.status];
                  const riskMeta = RISK_META[g.risk];
                  return (
                    <tr key={g.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${riskMeta.badgeClass}`}
                        >
                          {riskMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {g.agent}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">#{g.channel}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {g.title}
                        </div>
                        {g.reply && (
                          <div className="mt-0.5 text-[11px] text-indigo-600 dark:text-indigo-400">
                            Reply: {g.reply}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {formatRelativeTime(g.resolved_at || g.created_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
