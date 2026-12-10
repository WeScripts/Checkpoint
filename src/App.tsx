import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCheck,
  Command,
  History,
  Inbox,
  Moon,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Terminal,
  Trash2,
} from 'lucide-react';
import type { CheckpointTab, GateRisk } from './types';
import { useGateStream } from './hooks/useGateStream';
import { RISK_META } from './lib/status';
import { buildGatesMarkdown, triggerDownload } from './lib/gateClient';
import { CommandPalette, type CommandItem } from './components/CommandPalette';
import { GateCard } from './features/inbox/GateCard';
import { ApiTokenModal } from './features/auth/ApiTokenModal';

const GateHistoryPanel = lazy(() =>
  import('./features/history/GateHistoryPanel').then((m) => ({ default: m.GateHistoryPanel }))
);
const GatePromptPanel = lazy(() =>
  import('./features/prompt/GatePromptPanel').then((m) => ({ default: m.GatePromptPanel }))
);
const ApiGuidePanel = lazy(() =>
  import('./features/api-guide/ApiGuidePanel').then((m) => ({ default: m.ApiGuidePanel }))
);

function parseTabFromHash(): CheckpointTab {
  if (typeof window === 'undefined') return 'inbox';
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  if (raw === 'history' || raw === 'prompt' || raw === 'api') return raw;
  return 'inbox';
}

export default function App() {
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const {
    gates,
    loading,
    connected,
    authRequired,
    setAuthRequired,
    reload,
    submitGate,
    decideGate,
    bulkDecideGates,
    clearGates,
  } = useGateStream(notificationsEnabled);

  const [tab, setTab] = useState<CheckpointTab>(parseTabFromHash);
  const [dark, setDark] = useState(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  );
  const [focusedIdx, setFocusedIdx] = useState(-1);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [riskFilter, setRiskFilter] = useState<'all' | GateRisk>('all');
  const [agentFilter, setAgentFilter] = useState('all');
  const [channelFilter, setChannelFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const onHash = () => setTab(parseTabFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigateTab = (next: CheckpointTab) => {
    setTab(next);
    window.location.hash = `#/${next}`;
  };

  const toggleTheme = () => {
    setDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      try {
        localStorage.setItem('checkpoint_theme', next ? 'dark' : 'light');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const toggleNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    if (!notificationsEnabled && Notification.permission === 'default') {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return;
    }
    setNotificationsEnabled((v) => !v);
  };

  const pendingGates = useMemo(() => {
    return gates
      .filter((g) => g.status === 'pending')
      .sort((a, b) => {
        const riskDiff = RISK_META[a.risk].order - RISK_META[b.risk].order;
        if (riskDiff !== 0) return riskDiff;
        return Date.parse(a.created_at) - Date.parse(b.created_at);
      });
  }, [gates]);

  const pendingAgents = useMemo(
    () => Array.from(new Set(pendingGates.map((g) => g.agent))).sort(),
    [pendingGates]
  );

  const pendingChannels = useMemo(
    () => Array.from(new Set(pendingGates.map((g) => g.channel))).sort(),
    [pendingGates]
  );

  const filteredPendingGates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pendingGates.filter((g) => {
      if (riskFilter !== 'all' && g.risk !== riskFilter) return false;
      if (agentFilter !== 'all' && g.agent !== agentFilter) return false;
      if (channelFilter !== 'all' && g.channel !== channelFilter) return false;
      if (q) {
        const hay = `${g.title} ${g.prompt} ${g.command || ''} ${g.agent} ${g.channel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [pendingGates, riskFilter, agentFilter, channelFilter, search]);

  const lowRiskPendingIds = useMemo(
    () => pendingGates.filter((g) => g.risk === 'low').map((g) => g.id),
    [pendingGates]
  );

  const resolvedGates = useMemo(
    () => gates.filter((g) => g.status !== 'pending'),
    [gates]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (tab !== 'inbox' || filteredPendingGates.length === 0) return;

      if (e.key === 'j') {
        setFocusedIdx((i) => Math.min(filteredPendingGates.length - 1, i + 1));
      } else if (e.key === 'k') {
        setFocusedIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'a' && focusedIdx >= 0 && filteredPendingGates[focusedIdx]) {
        void decideGate(filteredPendingGates[focusedIdx].id, { decision: 'approved' });
      } else if (e.key === 'r' && focusedIdx >= 0 && filteredPendingGates[focusedIdx]) {
        void decideGate(filteredPendingGates[focusedIdx].id, { decision: 'rejected' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [decideGate, filteredPendingGates, focusedIdx, tab]);

  const commandItems: CommandItem[] = [
    { id: 'tab-inbox', label: 'Go to Pending Inbox', hint: '#/inbox', onSelect: () => navigateTab('inbox') },
    { id: 'tab-history', label: 'Go to Audit History', hint: '#/history', onSelect: () => navigateTab('history') },
    { id: 'tab-prompt', label: 'Go to Gate Prompt', hint: '#/prompt', onSelect: () => navigateTab('prompt') },
    { id: 'tab-api', label: 'Go to API Guide', hint: '#/api', onSelect: () => navigateTab('api') },
    {
      id: 'toggle-theme',
      label: dark ? 'Switch to Light Mode' : 'Switch to Dark Mode',
      onSelect: toggleTheme,
    },
    {
      id: 'export-md',
      label: `Export Audit Markdown (${gates.length})`,
      onSelect: () =>
        triggerDownload('checkpoint-audit.md', buildGatesMarkdown(gates), 'text/markdown;charset=utf-8'),
    },
  ];

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex h-13 max-w-5xl items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <span className="text-sm font-bold tracking-tight">Checkpoint</span>
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium sm:inline-flex ${
                connected
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  connected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                }`}
              />
              {connected ? 'Live' : 'Connecting'}
            </span>
          </div>

          <nav className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                ['inbox', `Inbox (${pendingGates.length})`, Inbox],
                ['history', 'History', History],
                ['prompt', 'AI Prompt', Sparkles],
                ['api', 'API', Terminal],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => navigateTab(key)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  tab === key
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              title="Command Palette (Cmd/Ctrl+K)"
              className="hidden items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 sm:inline-flex dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Command className="h-3.5 w-3.5" />
              <span>Cmd+K</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleNotifications()}
              title={notificationsEnabled ? 'Disable notifications' : 'Enable notifications'}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              {notificationsEnabled ? <Bell className="h-3.5 w-3.5 text-indigo-600" /> : <BellOff className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              title="Toggle theme"
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              {dark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl p-4 sm:p-6">
        {tab === 'inbox' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Pending Approval Gates ({pendingGates.length})
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sorted by risk level. Shortcuts: <kbd className="rounded bg-slate-200 px-1 dark:bg-slate-800">j</kbd>/<kbd className="rounded bg-slate-200 px-1 dark:bg-slate-800">k</kbd> navigate, <kbd className="rounded bg-slate-200 px-1 dark:bg-slate-800">a</kbd> approve, <kbd className="rounded bg-slate-200 px-1 dark:bg-slate-800">r</kbd> reject.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {lowRiskPendingIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      void bulkDecideGates(lowRiskPendingIds, {
                        decision: 'approved',
                        reply: 'Batch approved low-risk gates',
                      })
                    }
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Approve Low-Risk ({lowRiskPendingIds.length})
                  </button>
                )}

                {gates.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('Clear all gates from Checkpoint?')) {
                        void clearGates();
                      }
                    }}
                    className="inline-flex items-center gap-1.5 text-xs text-rose-600 hover:text-rose-700 dark:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear All
                  </button>
                )}
              </div>
            </div>

            {pendingGates.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                <div className="relative min-w-[180px] flex-1">
                  <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter pending gates..."
                    className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pr-2.5 pl-8 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                <select
                  value={riskFilter}
                  onChange={(e) => setRiskFilter(e.target.value as 'all' | GateRisk)}
                  className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="all">All risks</option>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>

                <select
                  value={agentFilter}
                  onChange={(e) => setAgentFilter(e.target.value)}
                  className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="all">All agents</option>
                  {pendingAgents.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>

                <select
                  value={channelFilter}
                  onChange={(e) => setChannelFilter(e.target.value)}
                  className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="all">All channels</option>
                  {pendingChannels.map((c) => (
                    <option key={c} value={c}>#{c}</option>
                  ))}
                </select>
              </div>
            )}

            {loading ? (
              <div className="py-12 text-center text-sm text-slate-500">Loading Checkpoint inbox...</div>
            ) : pendingGates.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900/50">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  All clear — no agents waiting on approval
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Copy a Start-of-Chat Gate Prompt or simulate a pending gate from the API tab.
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigateTab('prompt')}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Get Gate Prompt
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTab('api')}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                  >
                    Simulate Gate
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredPendingGates.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/50">
                    No pending gates match your current filters.
                  </div>
                ) : (
                  filteredPendingGates.map((gate, i) => (
                    <GateCard
                      key={gate.id}
                      gate={gate}
                      focused={i === focusedIdx}
                      onResolve={decideGate}
                    />
                  ))
                )}
              </div>
            )}
          </div>
        )}

        <Suspense fallback={<div className="py-12 text-center text-xs text-slate-500">Loading...</div>}>
          {tab === 'history' && <GateHistoryPanel gates={resolvedGates} />}
          {tab === 'prompt' && <GatePromptPanel />}
          {tab === 'api' && <ApiGuidePanel onSimulateGate={submitGate} />}
        </Suspense>
      </main>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        items={commandItems}
      />

      <ApiTokenModal
        open={authRequired}
        onClose={() => setAuthRequired(false)}
        onSaved={() => void reload()}
      />
    </div>
  );
}
