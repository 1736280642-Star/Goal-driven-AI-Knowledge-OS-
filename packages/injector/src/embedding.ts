import { contentHash, Database, MemoryEmbeddingRepo, nowIso } from '@ai-knowledge-os/core';
import type { L1Fact } from '@ai-knowledge-os/core';

export interface EmbeddingProvider {
  readonly name: string;
  readonly model: string;
  embed(texts: string[]): Promise<number[][]>;
}

export interface OpenAICompatibleEmbeddingOptions {
  baseUrl: string;
  model: string;
  apiKey?: string;
  resolveApiKey?: () => Promise<string | undefined>;
  timeoutMs?: number;
  batchSize?: number;
}

/** OpenAI-compatible /embeddings 客户端；运行时凭证不会进入数据库或返回值。 */
export class OpenAICompatibleEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'openai-compatible';
  readonly model: string;
  private readonly batchSize: number;

  constructor(private options: OpenAICompatibleEmbeddingOptions) {
    this.model = options.model;
    this.batchSize = options.batchSize ?? 64;
  }

  async embed(texts: string[]): Promise<number[][]> {
    const output: number[][] = [];
    for (let offset = 0; offset < texts.length; offset += this.batchSize) {
      const batch = texts.slice(offset, offset + this.batchSize);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.options.timeoutMs ?? 30_000);
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        const apiKey = this.options.resolveApiKey ? await this.options.resolveApiKey() : this.options.apiKey;
        if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
        const response = await fetch(`${this.options.baseUrl.replace(/\/$/, '')}/embeddings`, {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify({ model: this.model, input: batch }),
        });
        if (!response.ok) throw new Error(`Embedding request failed: HTTP ${response.status}`);
        const payload = await response.json() as any;
        const rows = Array.isArray(payload?.data) ? [...payload.data].sort((a, b) => a.index - b.index) : [];
        const vectors = rows.map((row) => row.embedding).filter((vector) => Array.isArray(vector));
        if (vectors.length !== batch.length || vectors.some((vector) => !vector.length || vector.some((value: unknown) => typeof value !== 'number' || !Number.isFinite(value)))) {
          throw new Error('Embedding response shape is invalid');
        }
        output.push(...vectors);
      } finally {
        clearTimeout(timer);
      }
    }
    return output;
  }
}

export class EmbeddingService {
  private repo: MemoryEmbeddingRepo;

  constructor(db: Database, readonly provider: EmbeddingProvider) {
    this.repo = new MemoryEmbeddingRepo(db);
  }

  async indexFacts(facts: L1Fact[]): Promise<Map<string, number[]>> {
    const vectors = new Map<string, number[]>();
    const missing: L1Fact[] = [];
    for (const fact of facts) {
      const hash = contentHash(fact.content);
      const cached = this.repo.get(fact.id);
      if (cached && cached.provider === this.provider.name && cached.model === this.provider.model && cached.content_hash === hash) {
        vectors.set(fact.id, cached.vector);
      } else {
        missing.push(fact);
      }
    }
    if (missing.length) {
      const embedded = await this.provider.embed(missing.map((fact) => fact.content));
      missing.forEach((fact, index) => {
        const vector = embedded[index];
        this.repo.upsert({
          fact_id: fact.id,
          provider: this.provider.name,
          model: this.provider.model,
          content_hash: contentHash(fact.content),
          dimensions: vector.length,
          vector,
          updated_at: nowIso(),
        });
        vectors.set(fact.id, vector);
      });
    }
    return vectors;
  }

  async prepare(query: string, facts: L1Fact[]): Promise<{ queryVector: number[]; documentVectors: Map<string, number[]> }> {
    const documentVectors = await this.indexFacts(facts);
    const [queryVector] = await this.provider.embed([query]);
    return { queryVector, documentVectors };
  }
}
