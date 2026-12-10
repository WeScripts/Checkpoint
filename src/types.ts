export type GateType = 'confirm' | 'choice' | 'input' | 'command';

export type GateRisk = 'low' | 'medium' | 'high' | 'critical';

export type GateStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'replied'
  | 'expired'
  | 'canceled';

export type GateDecision = 'approved' | 'rejected' | 'replied';

export interface Gate {
  id: string;
  agent: string;
  channel: string;
  task_id: string;
  step: number;
  type: GateType;
  risk: GateRisk;
  status: GateStatus;
  title: string;
  prompt: string;
  command?: string;
  cwd?: string;
  options?: string[];
  reply?: string;
  resolved_by?: string;
  ttl_seconds: number;
  expires_at: string;
  created_at: string;
  resolved_at?: string;
  idempotency_key: string;
}

export interface CreateGateInput {
  agent?: string;
  channel?: string;
  task_id?: string;
  step?: number;
  type?: GateType;
  risk?: GateRisk;
  title: string;
  prompt?: string;
  command?: string;
  cwd?: string;
  options?: string[];
  ttl_seconds?: number;
  idempotency_key?: string;
}

export interface ResolveGateInput {
  decision: GateDecision;
  reply?: string;
  resolved_by?: string;
}

export type CheckpointTab = 'inbox' | 'history' | 'prompt' | 'api';
