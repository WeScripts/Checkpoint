import { useState, type FormEvent } from 'react';
import { KeyRound, X } from 'lucide-react';
import { getStoredToken, setStoredToken } from '../../lib/gateClient';

export function ApiTokenModal({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [token, setToken] = useState(() => getStoredToken());

  if (!open) return null;

  function handleSave(e: FormEvent) {
    e.preventDefault();
    setStoredToken(token);
    onSaved();
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Checkpoint API Bearer Token
          </h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={handleSave} className="space-y-3">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Enter your <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">CHECKPOINT_API_KEY</code>{' '}
            token to authorize gate approvals from this device.
          </p>
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-slate-400" />
            <input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Bearer token..."
              className="h-9 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 rounded-lg border border-slate-200 px-3 text-xs font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-8 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Save & Reconnect
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
