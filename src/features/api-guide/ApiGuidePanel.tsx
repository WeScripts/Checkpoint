import { useState } from 'react';
import { Play } from 'lucide-react';
import type { CreateGateInput } from '../../types';

export function ApiGuidePanel({
  onSimulateGate,
}: {
  onSimulateGate: (input: CreateGateInput) => Promise<unknown>;
}) {
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState('');

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3046';

  const curlSnippet = `# 1. Create a pending gate
GATE_ID=$(curl -s -X POST ${origin}/api/gates \\
  -H "Content-Type: application/json" \\
  -d '{
    "agent": "Claude Code",
    "channel": "db-migrate",
    "type": "command",
    "risk": "high",
    "title": "Apply production schema migration?",
    "command": "npx drizzle-kit push --force",
    "ttl_seconds": 300
  }' | jq -r '.gate.id')

# 2. Block until human approves or rejects
curl -s "${origin}/api/gates/$GATE_ID/wait?timeout_ms=300000"`;

  async function triggerDemo() {
    setSending(true);
    setNote('');
    try {
      await onSimulateGate({
        agent: 'Checkpoint Demo',
        channel: 'demo-gate',
        step: Math.floor(Math.random() * 9) + 1,
        type: 'command',
        risk: 'high',
        title: 'Run database migration on staging?',
        prompt: 'Simulated agent gate: approve or reject this command from the Inbox tab.',
        command: 'npx drizzle-kit push --force',
        cwd: 'D:\\repositories\\MyApp',
        ttl_seconds: 300,
      });
      setNote('Demo gate created! Switch to the Inbox tab to approve or reject it.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Gate API & Long-Poll Reference
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Create blocking gates from any agent, CLI, or script and wait for human resolution.
          </p>
        </div>

        <button
          type="button"
          onClick={triggerDemo}
          disabled={sending}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
        >
          <Play className="h-3.5 w-3.5" />
          {sending ? 'Creating...' : 'Simulate Pending Gate'}
        </button>
      </div>

      {note && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
          {note}
        </div>
      )}

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <ul className="space-y-1.5 font-mono text-xs text-slate-600 dark:text-slate-300">
          <li><span className="font-semibold text-indigo-600">POST</span> /api/gates — Create a pending gate</li>
          <li><span className="font-semibold text-emerald-600">GET</span> /api/gates/:id/wait?timeout_ms=60000 — Long-poll until resolved</li>
          <li><span className="font-semibold text-indigo-600">POST</span> /api/gates/:id/resolve — Approve, reject, or reply</li>
          <li><span className="font-semibold text-emerald-600">GET</span> /api/gates/stream — Live SSE stream for the Inbox UI</li>
        </ul>

        <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
          {curlSnippet}
        </pre>
      </div>
    </div>
  );
}
