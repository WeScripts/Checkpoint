// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApiApp, redactSecrets } from './server';

const tempDirs: string[] = [];

function makeTempDataFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'checkpoint-test-'));
  tempDirs.push(dir);
  return path.join(dir, 'gates.json');
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('Checkpoint API server', () => {
  it('redacts secrets from gate prompts and commands', () => {
    const redacted = redactSecrets('DATABASE_URL=postgres://user:pass@db/app Bearer tok_123');
    expect(redacted).not.toContain('tok_123');
    expect(redacted).toContain('[REDACTED]');
  });

  it('creates a gate, deduplicates by idempotency_key, and wakes up long-poll waiter on resolve', async () => {
    const app = createApiApp({ dataFile: makeTempDataFile() });

    const created = await request(app).post('/api/gates').send({
      agent: 'Claude Code',
      channel: 'db-migrate',
      step: 3,
      type: 'command',
      risk: 'high',
      title: 'Run Drizzle migration?',
      command: 'npx drizzle-kit push',
      idempotency_key: 'db-migrate:3:gate',
    });

    expect(created.status).toBe(201);
    const gateId = created.body.gate.id;

    const dup = await request(app).post('/api/gates').send({
      title: 'Duplicate',
      idempotency_key: 'db-migrate:3:gate',
    });
    expect(dup.status).toBe(200);
    expect(dup.body.deduplicated).toBe(true);

    const waitPromise = request(app).get(`/api/gates/${gateId}/wait?timeout_ms=5000`);

    await new Promise((r) => setTimeout(r, 40));

    const resolved = await request(app)
      .post(`/api/gates/${gateId}/resolve`)
      .send({ decision: 'approved', reply: 'Go ahead' });

    expect(resolved.status).toBe(200);
    expect(resolved.body.gate.status).toBe('approved');

    const waitRes = await waitPromise;
    expect(waitRes.status).toBe(200);
    expect(waitRes.body.timedOut).toBe(false);
    expect(waitRes.body.gate.status).toBe('approved');
    expect(waitRes.body.gate.reply).toBe('Go ahead');
  });

  it('enforces Bearer token when apiKey is configured', async () => {
    const app = createApiApp({ dataFile: makeTempDataFile(), apiKey: 'gate-secret' });

    const unauth = await request(app).post('/api/gates').send({ title: 'Test gate' });
    expect(unauth.status).toBe(401);

    const auth = await request(app)
      .post('/api/gates')
      .set('Authorization', 'Bearer gate-secret')
      .send({ title: 'Test gate' });
    expect(auth.status).toBe(201);
  });

  it('supports bulk-resolve across multiple pending gates', async () => {
    const app = createApiApp({ dataFile: makeTempDataFile() });

    const g1 = await request(app).post('/api/gates').send({ title: 'Gate 1', risk: 'low' });
    const g2 = await request(app).post('/api/gates').send({ title: 'Gate 2', risk: 'low' });

    const bulk = await request(app)
      .post('/api/gates/bulk-resolve')
      .send({
        ids: [g1.body.gate.id, g2.body.gate.id],
        decision: 'approved',
        reply: 'Batch approved',
      });

    expect(bulk.status).toBe(200);
    expect(bulk.body.count).toBe(2);
    expect(bulk.body.gates.every((g: { status: string }) => g.status === 'approved')).toBe(true);
  });
});
