import { useCallback, useEffect, useState } from 'react';
import type { CreateGateInput, Gate, ResolveGateInput } from '../types';
import {
  bulkResolveGates,
  cancelGate,
  clearAllGates,
  createGate,
  fetchGates,
  resolveGate,
  UnauthorizedError,
} from '../lib/gateClient';

function upsertGate(list: Gate[], gate: Gate): Gate[] {
  const filtered = list.filter((g) => g.id !== gate.id);
  return [gate, ...filtered].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
  );
}

export function useGateStream(notificationsEnabled: boolean) {
  const [gates, setGates] = useState<Gate[]>([]);
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchGates();
      setGates(list);
      setAuthRequired(false);
    } catch (err) {
      if (err instanceof UnauthorizedError) setAuthRequired(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    const es = new EventSource('/api/gates/stream');

    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);

    es.addEventListener('gate:created', (evt) => {
      try {
        const gate = JSON.parse((evt as MessageEvent).data) as Gate;
        setGates((prev) => upsertGate(prev, gate));
        if (
          notificationsEnabled &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted' &&
          (gate.risk === 'high' || gate.risk === 'critical' || document.hidden)
        ) {
          new Notification(`Checkpoint: ${gate.agent} (${gate.risk})`, {
            body: gate.title,
          });
        }
      } catch {
        // ignore
      }
    });

    for (const evtName of ['gate:resolved', 'gate:expired', 'gate:canceled']) {
      es.addEventListener(evtName, (evt) => {
        try {
          const gate = JSON.parse((evt as MessageEvent).data) as Gate;
          setGates((prev) => upsertGate(prev, gate));
        } catch {
          // ignore
        }
      });
    }

    es.addEventListener('gates:cleared', () => {
      setGates([]);
    });

    return () => {
      es.close();
      setConnected(false);
    };
  }, [notificationsEnabled]);

  const submitGate = useCallback(async (input: CreateGateInput) => {
    try {
      const gate = await createGate(input);
      setGates((prev) => upsertGate(prev, gate));
      return gate;
    } catch (err) {
      if (err instanceof UnauthorizedError) setAuthRequired(true);
      throw err;
    }
  }, []);

  const decideGate = useCallback(async (id: string, input: ResolveGateInput) => {
    try {
      const gate = await resolveGate(id, input);
      setGates((prev) => upsertGate(prev, gate));
      return gate;
    } catch (err) {
      if (err instanceof UnauthorizedError) setAuthRequired(true);
      throw err;
    }
  }, []);

  const bulkDecideGates = useCallback(async (ids: string[], input: ResolveGateInput) => {
    try {
      const updated = await bulkResolveGates(ids, input);
      setGates((prev) => {
        let next = prev;
        for (const g of updated) {
          next = upsertGate(next, g);
        }
        return next;
      });
      return updated;
    } catch (err) {
      if (err instanceof UnauthorizedError) setAuthRequired(true);
      throw err;
    }
  }, []);

  const abortGate = useCallback(async (id: string) => {
    try {
      const gate = await cancelGate(id);
      setGates((prev) => upsertGate(prev, gate));
    } catch (err) {
      if (err instanceof UnauthorizedError) setAuthRequired(true);
      throw err;
    }
  }, []);

  const clearGates = useCallback(async () => {
    try {
      await clearAllGates();
      setGates([]);
    } catch (err) {
      if (err instanceof UnauthorizedError) setAuthRequired(true);
      throw err;
    }
  }, []);

  return {
    gates,
    loading,
    connected,
    authRequired,
    setAuthRequired,
    reload: load,
    submitGate,
    decideGate,
    bulkDecideGates,
    abortGate,
    clearGates,
  };
}
