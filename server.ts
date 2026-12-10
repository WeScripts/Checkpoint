import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response, type NextFunction } from 'express';
import dotenv from 'dotenv';
import type {
  CreateGateInput,
  Gate,
  GateDecision,
  GateRisk,
  GateType,
  ResolveGateInput,
} from './src/types.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface CheckpointConfig {
  port: number;
  host: string;
  dataFile: string;
  maxGates: number;
  defaultTtlSeconds: number;
  apiKey?: string;
  relayUrl?: string;
  relayApiKey?: string;
}

export function loadConfig(): CheckpointConfig {
  const configPath = path.resolve(__dirname, 'checkpoint.config.json');
  let fileConfig: Partial<CheckpointConfig> = {};
  if (fs.existsSync(configPath)) {
    try {
      fileConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    } catch {
      fileConfig = {};
    }
  }

  return {
    port: Number(process.env.PORT || fileConfig.port || 3046),
    host: process.env.HOST || fileConfig.host || '0.0.0.0',
    dataFile: process.env.CHECKPOINT_DATA_FILE || fileConfig.dataFile || 'data/gates.json',
    maxGates: Number(process.env.CHECKPOINT_MAX_GATES || fileConfig.maxGates || 500),
    defaultTtlSeconds: Number(
      process.env.CHECKPOINT_DEFAULT_TTL || fileConfig.defaultTtlSeconds || 600
    ),
    apiKey: process.env.CHECKPOINT_API_KEY || undefined,
    relayUrl: (process.env.RELAY_URL || fileConfig.relayUrl || '').replace(/\/+$/, '') || undefined,
    relayApiKey: process.env.RELAY_API_KEY || undefined,
  };
}

const VALID_TYPES = new Set<GateType>(['confirm', 'choice', 'input', 'command']);
const VALID_RISKS = new Set<GateRisk>(['low', 'medium', 'high', 'critical']);
const VALID_DECISIONS = new Set<GateDecision>(['approved', 'rejected', 'replied']);

export function redactSecrets(input: string): string {
  return input
    .replace(/(Bearer\s+)[A-Za-z0-9._\-+=]+/gi, '$1[REDACTED]')
    .replace(/\bsk-[A-Za-z0-9_-]{16,}\b/g, '[REDACTED_KEY]')
    .replace(/\b(ghp|gho|ghu|ghs|glpat)-[A-Za-z0-9_-]{12,}\b/g, '[REDACTED_TOKEN]')
    .replace(
      /\b(password|passwd|secret|api_key|apikey|access_token|auth_token)\s*[:=]\s*(['"]?)[^\s'"]+\2/gi,
      '$1=[REDACTED]'
    )
    .replace(/(https?:\/\/)([^:\s/@]+):([^@\s/]+)@/gi, '$1[REDACTED]:[REDACTED]@');
}

function sanitizeText(input: unknown, maxLen = 4000): string {
  if (typeof input !== 'string') return '';
  return redactSecrets(input.trim()).slice(0, maxLen);
}

function normalizeSlug(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || fallback;
}

export interface ApiAppOptions {
  dataFile?: string;
  maxGates?: number;
  defaultTtlSeconds?: number;
  apiKey?: string;
  relayUrl?: string;
  relayApiKey?: string;
}

export function createApiApp(options: ApiAppOptions = {}) {
  const config = loadConfig();
  const dataFile = path.resolve(__dirname, options.dataFile ?? config.dataFile);
  const maxGates = options.maxGates ?? config.maxGates;
  const defaultTtlSeconds = options.defaultTtlSeconds ?? config.defaultTtlSeconds;
  const apiKey = options.apiKey ?? config.apiKey;
  const relayUrl = options.relayUrl ?? config.relayUrl;
  const relayApiKey = options.relayApiKey ?? config.relayApiKey;

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const sseClients = new Set<Response>();
  const sseRingBuffer: Array<{ id: number; frame: string }> = [];
  let sseSeq = 0;
  const waiters = new Map<string, Set<(gate: Gate) => void>>();
  let gates: Gate[] = [];

  function ensureDataDir() {
    const dir = path.dirname(dataFile);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  function loadGates() {
    try {
      if (fs.existsSync(dataFile)) {
        const raw = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
        if (Array.isArray(raw)) gates = raw;
      }
    } catch {
      gates = [];
    }
  }

  function saveGates() {
    ensureDataDir();
    fs.writeFileSync(dataFile, JSON.stringify(gates.slice(0, maxGates), null, 2), 'utf8');
  }

  function broadcast(event: string, data: unknown) {
    sseSeq += 1;
    const frame = `id: ${sseSeq}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    sseRingBuffer.push({ id: sseSeq, frame });
    if (sseRingBuffer.length > 200) {
      sseRingBuffer.shift();
    }
    for (const res of sseClients) {
      try {
        res.write(frame);
      } catch {
        sseClients.delete(res);
      }
    }
  }

  function notifyWaiters(gate: Gate) {
    const set = waiters.get(gate.id);
    if (!set) return;
    waiters.delete(gate.id);
    for (const resolveFn of set) {
      try {
        resolveFn(gate);
      } catch {
        // ignore
      }
    }
  }

  async function mirrorToRelay(gate: Gate, eventType: 'opened' | 'resolved' | 'expired' | 'canceled') {
    if (!relayUrl) return;
    try {
      const status =
        eventType === 'opened'
          ? 'waiting_user'
          : eventType === 'resolved' && gate.status !== 'rejected'
            ? 'done'
            : 'canceled';
      const text =
        eventType === 'opened'
          ? `[Checkpoint] Gate (${gate.risk.toUpperCase()}): ${gate.title}`
          : `[Checkpoint] Gate ${gate.status}: ${gate.title}${gate.reply ? ` — "${gate.reply}"` : ''}`;

      await fetch(`${relayUrl}/api/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(relayApiKey ? { Authorization: `Bearer ${relayApiKey}` } : {}),
        },
        body: JSON.stringify({
          schema: 2,
          task_id: gate.task_id,
          agent: gate.agent,
          channel: gate.channel,
          role: 'ops',
          step: gate.step,
          phase: 'meta',
          status,
          text,
          idempotency_key: `${gate.task_id}:${gate.step}:meta:gate-${gate.id.slice(0, 8)}-${eventType}`,
        }),
      });
    } catch {
      // Relay mirroring is best-effort
    }
  }

  function sweepExpiredGates() {
    const now = Date.now();
    let changed = false;
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      if (g.status === 'pending' && Date.parse(g.expires_at) <= now) {
        const expired: Gate = {
          ...g,
          status: 'expired',
          resolved_at: new Date(now).toISOString(),
        };
        gates[i] = expired;
        changed = true;
        broadcast('gate:expired', expired);
        notifyWaiters(expired);
        void mirrorToRelay(expired, 'expired');
      }
    }
    if (changed) saveGates();
  }

  const sweeper = setInterval(sweepExpiredGates, 5000);
  sweeper.unref();

  function requireAuth(req: Request, res: Response, next: NextFunction) {
    if (!apiKey) return next();
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (token !== apiKey) {
      return res.status(401).json({ error: 'Unauthorized: invalid or missing Bearer token' });
    }
    next();
  }

  loadGates();
  sweepExpiredGates();

  app.get('/api/health', (_req, res) => {
    sweepExpiredGates();
    res.json({
      ok: true,
      service: 'checkpoint',
      pending: gates.filter((g) => g.status === 'pending').length,
      total: gates.length,
      authRequired: Boolean(apiKey),
      relayConnected: Boolean(relayUrl),
    });
  });

  app.get('/api/gates/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(': connected\n\n');

    const rawLastId =
      (typeof req.headers['last-event-id'] === 'string' ? req.headers['last-event-id'] : '') ||
      (typeof req.query.lastEventId === 'string' ? req.query.lastEventId : '');
    const lastId = Number(rawLastId);
    if (Number.isFinite(lastId) && lastId > 0) {
      for (const entry of sseRingBuffer) {
        if (entry.id > lastId) {
          res.write(entry.frame);
        }
      }
    }

    sseClients.add(res);
    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  app.get('/api/gates', (req, res) => {
    sweepExpiredGates();
    const { status, agent, channel } = req.query;
    let filtered = gates;
    if (typeof status === 'string' && status.trim()) {
      filtered = filtered.filter((g) => g.status === status.trim().toLowerCase());
    }
    if (typeof agent === 'string' && agent.trim()) {
      filtered = filtered.filter((g) => g.agent.toLowerCase() === agent.trim().toLowerCase());
    }
    if (typeof channel === 'string' && channel.trim()) {
      filtered = filtered.filter((g) => g.channel.toLowerCase() === channel.trim().toLowerCase());
    }
    res.json({ gates: filtered, total: filtered.length });
  });

  app.post('/api/gates', requireAuth, (req, res) => {
    sweepExpiredGates();
    const body = req.body as Partial<CreateGateInput>;
    if (!body || typeof body.title !== 'string' || !body.title.trim()) {
      return res.status(400).json({ error: '`title` is required and must be a non-empty string.' });
    }

    const agent = sanitizeText(body.agent || 'AI Agent', 120) || 'AI Agent';
    const channel = normalizeSlug(body.channel, 'general');
    const task_id = normalizeSlug(body.task_id, channel);
    const step = Number.isFinite(Number(body.step)) ? Math.max(1, Math.floor(Number(body.step))) : 1;
    const type: GateType = VALID_TYPES.has(body.type as GateType) ? (body.type as GateType) : 'confirm';
    const risk: GateRisk = VALID_RISKS.has(body.risk as GateRisk) ? (body.risk as GateRisk) : 'medium';
    const ttl_seconds = Number.isFinite(Number(body.ttl_seconds))
      ? Math.max(5, Math.min(86400, Math.floor(Number(body.ttl_seconds))))
      : defaultTtlSeconds;

    const idempotency_key =
      typeof body.idempotency_key === 'string' && body.idempotency_key.trim()
        ? body.idempotency_key.trim()
        : `${task_id}:${step}:gate:${crypto.randomUUID().slice(0, 8)}`;

    const existing = gates.find((g) => g.idempotency_key === idempotency_key);
    if (existing) {
      return res.status(200).json({
        gate: existing,
        deduplicated: true,
        wait_url: `/api/gates/${existing.id}/wait`,
      });
    }

    const nowMs = Date.now();
    const gate: Gate = {
      id: crypto.randomUUID(),
      agent,
      channel,
      task_id,
      step,
      type,
      risk,
      status: 'pending',
      title: sanitizeText(body.title, 300),
      prompt: sanitizeText(body.prompt || body.title, 4000),
      command: body.command ? sanitizeText(body.command, 2000) : undefined,
      cwd: body.cwd ? sanitizeText(body.cwd, 500) : undefined,
      options: Array.isArray(body.options)
        ? body.options.map((o) => sanitizeText(o, 120)).filter(Boolean).slice(0, 10)
        : undefined,
      ttl_seconds,
      expires_at: new Date(nowMs + ttl_seconds * 1000).toISOString(),
      created_at: new Date(nowMs).toISOString(),
      idempotency_key,
    };

    gates = [gate, ...gates].slice(0, maxGates);
    saveGates();
    broadcast('gate:created', gate);
    void mirrorToRelay(gate, 'opened');

    res.status(201).json({
      gate,
      deduplicated: false,
      wait_url: `/api/gates/${gate.id}/wait`,
    });
  });

  app.get('/api/gates/:id/wait', (req, res) => {
    sweepExpiredGates();
    const gate = gates.find((g) => g.id === req.params.id);
    if (!gate) {
      return res.status(404).json({ error: 'Gate not found.' });
    }
    if (gate.status !== 'pending') {
      return res.json({ gate, timedOut: false });
    }

    const timeoutMs = Math.max(
      1000,
      Math.min(300000, Number(req.query.timeout_ms) || 60000)
    );

    let settled = false;
    const set = waiters.get(gate.id) || new Set();
    waiters.set(gate.id, set);

    const onResolve = (resolvedGate: Gate) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      res.json({ gate: resolvedGate, timedOut: false });
    };

    set.add(onResolve);

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      set.delete(onResolve);
      if (set.size === 0) waiters.delete(gate.id);
      sweepExpiredGates();
      const latest = gates.find((g) => g.id === gate.id) || gate;
      res.json({ gate: latest, timedOut: latest.status === 'pending' });
    }, timeoutMs);

    req.on('close', () => {
      settled = true;
      clearTimeout(timer);
      set.delete(onResolve);
      if (set.size === 0) waiters.delete(gate.id);
    });
  });

  app.post('/api/gates/:id/resolve', requireAuth, (req, res) => {
    sweepExpiredGates();
    const idx = gates.findIndex((g) => g.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Gate not found.' });
    }

    const current = gates[idx];
    if (current.status !== 'pending') {
      return res.status(409).json({ error: `Gate is already ${current.status}.`, gate: current });
    }

    const body = req.body as Partial<ResolveGateInput>;
    const decision = body?.decision;
    if (!VALID_DECISIONS.has(decision as GateDecision)) {
      return res.status(400).json({ error: '`decision` must be approved, rejected, or replied.' });
    }

    const resolved: Gate = {
      ...current,
      status: decision as GateDecision,
      reply: body.reply ? sanitizeText(body.reply, 2000) : undefined,
      resolved_by: body.resolved_by ? sanitizeText(body.resolved_by, 120) : 'Human',
      resolved_at: new Date().toISOString(),
    };

    gates[idx] = resolved;
    saveGates();
    broadcast('gate:resolved', resolved);
    notifyWaiters(resolved);
    void mirrorToRelay(resolved, 'resolved');

    res.json({ gate: resolved });
  });

  app.post('/api/gates/bulk-resolve', requireAuth, (req, res) => {
    sweepExpiredGates();
    const { ids, decision, reply, resolved_by } = req.body as {
      ids?: string[];
      decision?: GateDecision;
      reply?: string;
      resolved_by?: string;
    };

    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: '`ids` must be a non-empty array.' });
    }
    if (!VALID_DECISIONS.has(decision as GateDecision)) {
      return res.status(400).json({ error: '`decision` must be approved, rejected, or replied.' });
    }

    const idSet = new Set(ids);
    const resolvedList: Gate[] = [];
    const nowIso = new Date().toISOString();
    const safeReply = reply ? sanitizeText(reply, 2000) : undefined;
    const safeBy = resolved_by ? sanitizeText(resolved_by, 120) : 'Human';

    gates = gates.map((g) => {
      if (!idSet.has(g.id) || g.status !== 'pending') return g;
      const next: Gate = {
        ...g,
        status: decision as GateDecision,
        reply: safeReply,
        resolved_by: safeBy,
        resolved_at: nowIso,
      };
      resolvedList.push(next);
      broadcast('gate:resolved', next);
      notifyWaiters(next);
      void mirrorToRelay(next, 'resolved');
      return next;
    });

    if (resolvedList.length > 0) saveGates();
    res.json({ gates: resolvedList, count: resolvedList.length });
  });

  app.post('/api/gates/:id/cancel', requireAuth, (req, res) => {
    const idx = gates.findIndex((g) => g.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Gate not found.' });
    }

    const current = gates[idx];
    if (current.status !== 'pending') {
      return res.json({ gate: current });
    }

    const canceled: Gate = {
      ...current,
      status: 'canceled',
      resolved_at: new Date().toISOString(),
    };

    gates[idx] = canceled;
    saveGates();
    broadcast('gate:canceled', canceled);
    notifyWaiters(canceled);
    void mirrorToRelay(canceled, 'canceled');

    res.json({ gate: canceled });
  });

  app.delete('/api/gates', requireAuth, (_req, res) => {
    for (const g of gates) {
      if (g.status === 'pending') {
        notifyWaiters({ ...g, status: 'canceled', resolved_at: new Date().toISOString() });
      }
    }
    gates = [];
    saveGates();
    broadcast('gates:cleared', { clearedAt: new Date().toISOString() });
    res.json({ ok: true });
  });

  return app;
}

async function startServer() {
  const config = loadConfig();
  const app = createApiApp();

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(config.port, config.host, () => {
    console.log(`Checkpoint listening on http://localhost:${config.port}`);
  });
}

if (process.env.VITEST !== 'true' && process.argv[1] === fileURLToPath(import.meta.url)) {
  startServer().catch((err) => {
    console.error('Failed to start Checkpoint server:', err);
    process.exit(1);
  });
}
