import { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';

const PRESETS = ['Claude Code', 'Cursor', 'Antigravity', 'Codex', 'Windsurf', 'Custom'];

export function GatePromptPanel() {
  const [agent, setAgent] = useState('Claude Code');
  const [customAgent, setCustomAgent] = useState('');
  const [channel, setChannel] = useState('feature-work');
  const [copied, setCopied] = useState(false);

  const effectiveAgent = agent === 'Custom' ? customAgent.trim() || 'AI Agent' : agent;
  const cleanChannel = channel.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-') || 'general';
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3046';

  const promptText = useMemo(
    () => `Whenever you encounter a risky shell command, destructive change, or ambiguous requirement, pause and request human approval via my Checkpoint Gate Inbox before proceeding:

1. Create a gate:
POST ${origin}/api/gates
Content-Type: application/json
{
  "agent": "${effectiveAgent}",
  "channel": "${cleanChannel}",
  "type": "command|confirm|choice|input",
  "risk": "low|medium|high|critical",
  "title": "<short question or action>",
  "prompt": "<context>",
  "command": "<optional shell command>",
  "ttl_seconds": 300
}

2. Wait for the human decision (blocks until approved/rejected/replied):
GET ${origin}/api/gates/<GATE_ID>/wait?timeout_ms=300000

3. Only proceed if gate.status is "approved" or "replied" (use gate.reply if provided). If "rejected" or "expired", abort safely.`,
    [cleanChannel, effectiveAgent, origin]
  );

  async function copyPrompt() {
    await navigator.clipboard.writeText(promptText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Start-of-Chat Gate Prompt
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Paste this into any AI coding session so the agent asks for your approval via Checkpoint before risky actions.
        </p>
      </div>

      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setAgent(p)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                agent === p
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {agent === 'Custom' && (
            <input
              value={customAgent}
              onChange={(e) => setCustomAgent(e.target.value)}
              placeholder="Custom Agent Name"
              className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          )}
          <input
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            placeholder="Channel slug (e.g. feature-work)"
            className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
          {promptText}
        </pre>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={copyPrompt}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copied Prompt!' : 'Copy Gate Prompt'}
          </button>
        </div>
      </div>
    </div>
  );
}
