export interface DistilledFact {
  l0_id: string;
  content: string;
  confidence: number;
  evidence_quote?: string;
}

export interface DistilledScene {
  theme: string;
  summary: string;
  fact_indices: number[]; // 指向 facts 的下标
}

export interface DistillRecord {
  id: string;
  content: string;
}

export interface DistillationResult {
  facts: DistilledFact[];   // 已通过证据门控
  gatedCount: number;       // 被门控拦截的候选数
  scenes: DistilledScene[];
}

export interface DistillerHealth {
  ok: boolean;
  mode: 'llm';
  provider: string;
  model?: string;
  latencyMs: number;
  message: string;
}

export interface Distiller {
  readonly name: string;
  distill(
    records: DistillRecord[],
    options?: { minConfidence?: number },
  ): DistillationResult | Promise<DistillationResult>;
  healthCheck?(): Promise<DistillerHealth>;
}

export interface DistillationSummary {
  processed: number;
  factsStored: number;
  gated: number;
  scenesStored: number;
  profileUpdated: boolean;
}
