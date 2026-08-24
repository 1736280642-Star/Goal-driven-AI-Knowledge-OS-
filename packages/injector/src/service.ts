import { Database, L1Repo, NodeRepo, EdgeRepo, L3ProfileRepo } from '@ai-knowledge-os/core';
import type { L1Fact, EntityNode, L3Profile } from '@ai-knowledge-os/core';
import { PreferenceService } from '@ai-knowledge-os/preference';
import { HybridRetriever } from './retriever';
import type { SearchResult, Retriever } from './retriever';
import { EmbeddingService } from './embedding';
import type { EmbeddingProvider } from './embedding';

export interface FeedbackSignals {
  weights(userId?: string): { vector: number; bm25: number };
  adjustments(userId?: string): Map<string, number>;
}

export interface InjectionContext {
  memories: L1Fact[];
  neighbors: EntityNode[];
  profile: L3Profile | undefined;
  preferences: Record<string, unknown>;
}

/**
 * 注入服务：每轮对话前检索 Top-K 记忆 + 图谱邻居 + 画像 + 偏好。
 * 真实 DSH 运行时经 systemPrompt.section + agent/pre-step 注入（见 DEVELOPMENT_PLAN §1.2）。
 */
export class InjectorService {
  private l1: L1Repo;
  private nodes: NodeRepo;
  private edges: EdgeRepo;
  private profiles: L3ProfileRepo;
  private preference: PreferenceService;
  private retriever: Retriever | undefined;
  private lastFactSignature = '';

  private embedding: EmbeddingService | undefined;

  constructor(db: Database, preference: PreferenceService, retriever?: Retriever, private feedback?: FeedbackSignals, embeddingProvider?: EmbeddingProvider) {
    this.l1 = new L1Repo(db);
    this.nodes = new NodeRepo(db);
    this.edges = new EdgeRepo(db);
    this.profiles = new L3ProfileRepo(db);
    this.preference = preference;
    this.retriever = retriever;
    this.embedding = embeddingProvider ? new EmbeddingService(db, embeddingProvider) : undefined;
  }

  retrieve(query: string, k = 5, userId = 'default'): SearchResult[] {
    // dislike 会把 verified 设为 false；此类记忆不再进入检索。
    const facts = this.l1.list().filter((f) => f.verified);
    const signature = facts.map((f) => `${f.id}:${f.content}:${f.verified}`).join('|');
    if (!this.retriever || signature !== this.lastFactSignature) {
      this.retriever = new HybridRetriever(facts);
      this.lastFactSignature = signature;
    }
    return this.retriever.retrieve(query, k, {
      weights: this.feedback?.weights(userId),
      adjustments: this.feedback?.adjustments(userId),
    });
  }

  async retrieveAsync(query: string, k = 5, userId = 'default'): Promise<SearchResult[]> {
    if (!this.embedding) return this.retrieve(query, k, userId);
    const facts = this.l1.list().filter((fact) => fact.verified);
    try {
      const prepared = await this.embedding.prepare(query, facts);
      return new HybridRetriever(facts, prepared.documentVectors).retrieve(query, k, {
        queryVector: prepared.queryVector,
        weights: this.feedback?.weights(userId),
        adjustments: this.feedback?.adjustments(userId),
      });
    } catch {
      return this.retrieve(query, k, userId);
    }
  }

  async indexFacts(facts?: L1Fact[]): Promise<number> {
    if (!this.embedding) return 0;
    const selected = facts ?? this.l1.list().filter((fact) => fact.verified);
    return (await this.embedding.indexFacts(selected)).size;
  }

  buildContext(query: string, userId = 'default'): InjectionContext {
    const memories = this.retrieve(query, 5, userId).map((r) => r.fact);
    return {
      memories,
      neighbors: this.expandNeighbors(memories, query),
      profile: this.profiles.getByUser(userId),
      preferences: this.preference.all(userId),
    };
  }

  async buildContextAsync(query: string, userId = 'default'): Promise<InjectionContext> {
    const memories = (await this.retrieveAsync(query, 5, userId)).map((result) => result.fact);
    return {
      memories,
      neighbors: this.expandNeighbors(memories, query),
      profile: this.profiles.getByUser(userId),
      preferences: this.preference.all(userId),
    };
  }

  /** 图谱邻居扩展：命中事实/查询中出现的实体名，再沿边取直接邻居。 */
  private expandNeighbors(memories: L1Fact[], query: string): EntityNode[] {
    const texts = [query, ...memories.map((m) => m.content)];
    const allNodes = this.nodes.list();
    const neighborIds = new Set<string>();
    for (const n of allNodes) {
      const hit = texts.some((t) => t.toLowerCase().includes(n.name.toLowerCase()));
      if (!hit) continue;
      neighborIds.add(n.id);
      for (const e of this.edges.listByNode(n.id)) {
        neighborIds.add(e.from_id === n.id ? e.to_id : e.from_id);
      }
    }
    return allNodes.filter((n) => neighborIds.has(n.id));
  }

  toPromptSection(ctx: InjectionContext): string {
    const lines: string[] = [];
    lines.push('【相关记忆】');
    for (const m of ctx.memories) lines.push(`- ${m.content} (来源: ${m.source_ids.join(', ')})`);
    if (ctx.neighbors.length) {
      lines.push('【图谱邻居】');
      for (const n of ctx.neighbors) lines.push(`- ${n.name}(${n.type})`);
    }
    if (ctx.profile) lines.push(`【画像】${ctx.profile.identity} / ${ctx.profile.tech_stack.join(', ')}`);
    const prefs = Object.entries(ctx.preferences).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(', ');
    lines.push(`【偏好】${prefs}`);
    return lines.join('\n');
  }
}
