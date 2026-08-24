import type { L1Fact, Asset } from '@ai-knowledge-os/core';

export type AssetType = Asset['type'];

export interface SynthesisStep {
  text: string;
  source_ids: string[];
}

export interface SynthesisDraft {
  type: AssetType;
  title: string;
  steps: SynthesisStep[];
  source_ids: string[];
}

export interface Synthesizer {
  readonly name: string;
  synthesize(facts: L1Fact[]): SynthesisDraft[];
}

export interface SynthesisSummary {
  created: number;
  updated: number;
  unchanged: number;
}
