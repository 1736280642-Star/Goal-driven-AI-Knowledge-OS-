import type { L1Fact } from '@ai-knowledge-os/core';
import { tokenize, jaccard } from './tokenize';
import { Bm25Index } from './bm25';

export interface SearchResult {
  fact: L1Fact;
  score: number;
}

export interface Retriever {
  readonly name: string;
  retrieve(query: string, k?: number, options?: RetrieveOptions): SearchResult[];
}

export interface RetrieveOptions {
  weights?: { vector: number; bm25: number };
  adjustments?: Map<string, number>;
  queryVector?: number[];
}

function cosine(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return normA && normB ? dot / (Math.sqrt(normA) * Math.sqrt(normB)) : 0;
}

/**
 * 混合检索：score = 0.6 * 向量分量 + 0.4 * BM25。
 * 配置 Embedding 时向量分量使用真实余弦相似度；未配置时回退 Jaccard，
 * 保证本地零配置仍可用，但不会把词项重叠伪装成真实语义检索。
 */
export class HybridRetriever implements Retriever {
  readonly name = 'hybrid';
  private docs: Array<{ id: string; tokens: string[] }>;
  private index: Bm25Index;
  private facts: L1Fact[];

  constructor(facts: L1Fact[], private vectors: Map<string, number[]> = new Map()) {
    this.facts = facts;
    this.docs = facts.map((f) => ({ id: f.id, tokens: tokenize(f.content) }));
    this.index = new Bm25Index(this.docs);
  }

  retrieve(query: string, k = 5, options: RetrieveOptions = {}): SearchResult[] {
    const weights = options.weights ?? { vector: 0.6, bm25: 0.4 };
    const totalWeight = weights.vector + weights.bm25 || 1;
    const vectorWeight = weights.vector / totalWeight;
    const bm25Weight = weights.bm25 / totalWeight;
    const qTokens = tokenize(query);
    const scored = this.facts.map((fact, i) => ({
      fact,
      bm25: this.index.score(qTokens, fact.id),
      vector: options.queryVector && this.vectors.has(fact.id)
        ? cosine(options.queryVector, this.vectors.get(fact.id)!)
        : jaccard(qTokens, this.docs[i].tokens),
    }));
    const maxBm25 = Math.max(0, ...scored.map((s) => s.bm25));
    const results: SearchResult[] = scored.map((s) => ({
      fact: s.fact,
      score: vectorWeight * Math.max(0, s.vector)
        + bm25Weight * (maxBm25 > 0 ? s.bm25 / maxBm25 : 0)
        + 0.05 * (options.adjustments?.get(s.fact.id) ?? 0),
    }));
    results.sort((a, b) => b.score - a.score);
    return results.slice(0, k);
  }
}
