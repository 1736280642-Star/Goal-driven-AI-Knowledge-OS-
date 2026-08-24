import { contentHash, newId, nowIso, type CollectionSource, type EntityEdge, type EntityNode, type L1Fact, type L2Scene } from '@ai-knowledge-os/core';
import { RssSourceAdapter, ReadableArticleFetcher, type ArticleTextFetcher, type CollectedItem } from '@ai-knowledge-os/collector';
import { RuleBasedDistiller, type Distiller } from '@ai-knowledge-os/distiller';
import { RuleBasedGraphBuilder, type GraphBuilder } from '@ai-knowledge-os/graph';
import { HybridRetriever, type EmbeddingProvider } from '@ai-knowledge-os/injector';
import { RuleBasedProfileGenerator, type FourAnswers, type OnboardingResult, type ProfileGenerator } from '@ai-knowledge-os/onboarding';
import { RuleBasedSynthesizer, type Synthesizer } from '@ai-knowledge-os/synthesizer';
import { PostgresKnowledgeStore } from './store';

function stableId(prefix: string, value: string): string {
  return `${prefix}-${contentHash(value).slice(0, 32)}`;
}

export interface CloudPipelineOptions {
  profileGenerator?: ProfileGenerator;
  distiller?: Distiller;
  graphBuilder?: GraphBuilder;
  synthesizer?: Synthesizer;
  articleFetcher?: ArticleTextFetcher;
  embeddingProvider?: EmbeddingProvider;
}

/** 云端纯异步流水线；所有状态均落 PostgreSQL，可被任意实例继续处理。 */
export class CloudKnowledgePipeline {
  private readonly profileGenerator: ProfileGenerator;
  private readonly distiller: Distiller;
  private readonly graphBuilder: GraphBuilder;
  private readonly synthesizer: Synthesizer;
  private readonly articleFetcher: ArticleTextFetcher;
  private readonly embeddingProvider?: EmbeddingProvider;

  constructor(readonly store: PostgresKnowledgeStore, options: CloudPipelineOptions = {}) {
    this.profileGenerator = options.profileGenerator ?? new RuleBasedProfileGenerator();
    this.distiller = options.distiller ?? new RuleBasedDistiller();
    this.graphBuilder = options.graphBuilder ?? new RuleBasedGraphBuilder();
    this.synthesizer = options.synthesizer ?? new RuleBasedSynthesizer();
    this.articleFetcher = options.articleFetcher ?? new ReadableArticleFetcher();
    this.embeddingProvider = options.embeddingProvider;
  }

  async onboard(answers: FourAnswers, userId = 'default'): Promise<OnboardingResult> {
    const generated = this.profileGenerator.generate(answers);
    const result: OnboardingResult = {
      ...generated,
      profile: { ...generated.profile, user_id: userId },
      collectionPlan: { ...generated.collectionPlan, user_id: userId },
    };
    await this.store.saveOnboarding(result, userId);
    return result;
  }

  async addRssSource(url: string, name = '', userId = 'default'): Promise<CollectionSource> {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('RSS source must use HTTP(S)');
    const now = nowIso();
    return this.store.upsertSource({ id: newId(), user_id: userId, type: 'rss', url: parsed.toString(), name, enabled: true, created_at: now, updated_at: now });
  }

  async collect(items: CollectedItem[], userId = 'default'): Promise<{ stored: number; skippedDuplicate: number }> {
    const plan = await this.store.getPlan(userId);
    const result = await this.store.collect(items, plan, userId);
    return { stored: result.stored, skippedDuplicate: result.skippedDuplicate };
  }

  async syncSource(sourceId: string): Promise<{ stored: number; skippedDuplicate: number; sourceId: string; userId: string }> {
    const source = await this.store.getSource(sourceId);
    if (!source) throw new Error(`Collection source not found: ${sourceId}`);
    if (!source.enabled) return { stored: 0, skippedDuplicate: 0, sourceId, userId: source.user_id };
    const items = await new RssSourceAdapter(source.url, this.articleFetcher).fetch();
    const result = await this.collect(items, source.user_id);
    return { ...result, sourceId, userId: source.user_id };
  }

  private async ensureEmbeddings(facts: L1Fact[]): Promise<Map<string, number[]>> {
    if (!this.embeddingProvider || !facts.length) return new Map();
    const vectors = await this.store.getEmbeddings(facts, this.embeddingProvider.name, this.embeddingProvider.model);
    const missing = facts.filter((fact) => !vectors.has(fact.id));
    if (missing.length) {
      const generated = await this.embeddingProvider.embed(missing.map((fact) => fact.content));
      if (generated.length !== missing.length) throw new Error('Embedding provider returned an unexpected vector count');
      for (let index = 0; index < missing.length; index += 1) {
        const fact = missing[index];
        const vector = generated[index];
        await this.store.upsertEmbedding({
          fact_id: fact.id, provider: this.embeddingProvider.name, model: this.embeddingProvider.model,
          content_hash: contentHash(fact.content), dimensions: vector.length, vector, updated_at: nowIso(),
        });
        vectors.set(fact.id, vector);
      }
    }
    return vectors;
  }

  async refresh(userId = 'default'): Promise<{ processed: number; facts: number; gated: number; scenes: number; nodes: number; edges: number; assets: number; embeddings: number }> {
    const records = await this.store.listUndistilled(userId);
    let gated = 0;
    let scenesStored = 0;
    if (records.length) {
      const distilled = await this.distiller.distill(records.map((record) => ({ id: record.id, content: record.raw_content })));
      gated = distilled.gatedCount;
      const facts: L1Fact[] = distilled.facts.map((fact) => ({
        id: stableId('fact', `${fact.l0_id}\u0000${fact.content}`), l0_id: fact.l0_id, content: fact.content,
        source_ids: [fact.l0_id], confidence: fact.confidence, verified: true, created_at: nowIso(),
      }));
      const scenes: L2Scene[] = distilled.scenes.map((scene) => {
        const factIds = scene.fact_indices.map((index) => facts[index]?.id).filter((id): id is string => Boolean(id));
        return { id: stableId('scene', `${scene.theme}\u0000${factIds.join(',')}`), theme: scene.theme, fact_ids: factIds, summary: scene.summary, created_at: nowIso() };
      });
      scenesStored = scenes.length;
      await this.store.saveDistillation(records, facts, scenes);
    }

    const allFacts = (await this.store.listFacts(userId)).filter((fact) => fact.verified);
    let vectors = new Map<string, number[]>();
    if (this.embeddingProvider) vectors = await this.ensureEmbeddings(allFacts);
    const built = this.graphBuilder.build(allFacts);
    const now = nowIso();
    const nodes: EntityNode[] = built.entities.map((entity) => ({
      id: stableId('node', `${userId}\u0000${entity.name.toLowerCase()}`), type: entity.type, name: entity.name, aliases: entity.aliases,
      source_ids: entity.source_ids, confidence: entity.confidence, goal_relevance: 0, created_at: now, updated_at: now,
    }));
    const nodeByName = new Map(nodes.map((node) => [node.name, node.id]));
    const edges: EntityEdge[] = built.edges.flatMap((edge) => {
      const from = nodeByName.get(edge.from);
      const to = nodeByName.get(edge.to);
      return from && to ? [{ from_id: from, to_id: to, type: edge.type, source_ids: edge.source_ids, confidence: edge.confidence, created_at: now }] : [];
    });
    await this.store.saveGraph(nodes, edges, userId);
    const assets = await this.store.saveAssets(this.synthesizer.synthesize(allFacts), userId);
    return { processed: records.length, facts: allFacts.length, gated, scenes: scenesStored, nodes: nodes.length, edges: edges.length, assets, embeddings: vectors.size };
  }

  async generateDigest(userId = 'default', query = 'AI 最新进展', date = new Date().toISOString().slice(0, 10)): Promise<unknown> {
    const facts = (await this.store.listFacts(userId)).filter((fact) => fact.verified);
    let vectors = new Map<string, number[]>();
    let queryVector: number[] | undefined;
    if (this.embeddingProvider && facts.length) {
      try {
        vectors = await this.ensureEmbeddings(facts);
        [queryVector] = await this.embeddingProvider.embed([query]);
      } catch {
        vectors = new Map();
      }
    }
    const results = new HybridRetriever(facts, vectors).retrieve(query, 8, { queryVector });
    const payload = {
      date, query,
      items: results.map((result) => ({ fact_id: result.fact.id, content: result.fact.content, source_ids: result.fact.source_ids, score: result.score })),
      mode: queryVector ? 'semantic+lexical' : 'lexical',
    };
    await this.store.upsertDigest({ id: newId(), user_id: userId, digest_date: date, query, payload, generated_at: nowIso() });
    return payload;
  }
}
