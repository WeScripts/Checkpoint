import type { CreateGateInput, Gate, ResolveGateInput } from '../types';

const TOKEN_KEY = 'checkpoint_api_token';

export class UnauthorizedError extends Error {
  constructor(message = 'Unauthorized') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

export function getStoredToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token: string) {
  try {
    if (token.trim()) {
      localStorage.setItem(TOKEN_KEY, token.trim());
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore
  }
}

function authHeaders(): Record<string, string> {
  const token = getStoredToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function parseJson<T>(res: Response): Promise<T> {
  if (res.status === 401) throw new UnauthorizedError();
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export async function fetchGates(): Promise<Gate[]> {
  const res = await fetch('/api/gates', { headers: authHeaders() });
  const data = await parseJson<{ gates: Gate[] }>(res);
  return data.gates;
}

export async function createGate(input: CreateGateInput): Promise<Gate> {
  const res = await fetch('/api/gates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(input),
  });
  const data = await parseJson<{ gate: Gate }>(res);
  return data.gate;
}

export async function resolveGate(id: string, input: ResolveGateInput): Promise<Gate> {
  const res = await fetch(`/api/gates/${encodeURIComponent(id)}/resolve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(input),
  });
  const data = await parseJson<{ gate: Gate }>(res);
  return data.gate;
}

export async function bulkResolveGates(ids: string[], input: ResolveGateInput): Promise<Gate[]> {
  const res = await fetch('/api/gates/bulk-resolve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ ids, ...input }),
  });
  const data = await parseJson<{ gates: Gate[] }>(res);
  return data.gates;
}

export async function cancelGate(id: string): Promise<Gate> {
  const res = await fetch(`/api/gates/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    headers: authHeaders(),
  });
  const data = await parseJson<{ gate: Gate }>(res);
  return data.gate;
}

export async function clearAllGates(): Promise<void> {
  const res = await fetch('/api/gates', {
    method: 'DELETE',
    headers: authHeaders(),
  });
  await parseJson<{ ok: boolean }>(res);
}

export function buildGatesMarkdown(gates: Gate[]): string {
  const lines = [
    '# Checkpoint Gate Audit Log',
    '',
    `Generated: ${new Date().toISOString()}`,
    `Total gates: ${gates.length}`,
    '',
  ];
  for (const g of gates) {
    lines.push(
      `## [${g.status.toUpperCase()}] ${g.title}`,
      `- **Agent:** ${g.agent} · **Channel:** \`#${g.channel}\` · **Risk:** \`${g.risk}\` · **Type:** \`${g.type}\``,
      `- **Created:** ${g.created_at}${g.resolved_at ? ` · **Resolved:** ${g.resolved_at}` : ''}`,
      g.command ? `- **Command:** \`${g.command}\`` : '',
      g.reply ? `- **Human Reply:** ${g.reply}` : '',
      '',
      g.prompt,
      ''
    );
  }
  return lines.filter((l) => l !== undefined).join('\n');
}

export function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
