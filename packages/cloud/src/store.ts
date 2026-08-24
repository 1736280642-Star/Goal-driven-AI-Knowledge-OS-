import {
  contentHash, newId, nowIso,
  type Asset, type CollectionPlan, type CollectionSource, type EntityEdge, type EntityNode,
  type L0Item, type L1Fact, type L2Scene, type MemoryEmbedding, type StoredDailyDigest,
} from '@ai-knowledge-os/core';
import { relevanceScore, summarize, type CollectedItem } from '@ai-knowledge-os/collector';
import type { OnboardingResult } from '@ai-knowledge-os/onboarding';
import type { SynthesisDraft } from '@ai-knowledge-os/synthesizer';
import { PostgresDatabase, type SqlExecutor } from './database';
import { migrateCloudSchema } from './migrations';

type CloudL0 = L0Item & { user_id: string; raw_content: string };

function iso(value: unknown): string | null {
  if (value == null) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function jsonArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}

export class PostgresKnowledgeStore {
  constructor(readonly db: PostgresDatabase) {}

  async migrate(): Promise<number> {
    return migrateCloudSchema(this.db, this.db.schema);
  }

  async saveOnboarding(result: OnboardingResult, userId = 'default'): Promise<void> {
    const t = (name: string) => this.db.table(name);
    await this.db.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO ${t('l3_profiles')} (id,user_id,identity,level,tech_stack,tone,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO UPDATE SET identity=EXCLUDED.identity,level=EXCLUDED.level,tech_stack=EXCLUDED.tech_stack,tone=EXCLUDED.tone,updated_at=EXCLUDED.updated_at`,
        [result.profile.id, userId, result.profile.identity, result.profile.level, JSON.stringify(result.profile.tech_stack), result.profile.tone, result.profile.updated_at],
      );
      await tx.query(
        `INSERT INTO ${t('goals')} (id,user_id,text,deadline,status,parent_id) VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (id) DO UPDATE SET text=EXCLUDED.text,deadline=EXCLUDED.deadline,status=EXCLUDED.status,parent_id=EXCLUDED.parent_id`,
        [result.goal.id, userId, result.goal.text, result.goal.deadline ?? null, result.goal.status, result.goal.parent_id],
      );
      for (const sub of result.subGoals) {
        await tx.query(`INSERT INTO ${t('sub_goals')} (id,goal_id,text,status) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO UPDATE SET text=EXCLUDED.text,status=EXCLUDED.status`, [sub.id, sub.goal_id, sub.text, sub.status]);
      }
      for (const gap of result.gaps) {
        await tx.query(`INSERT INTO ${t('gaps')} (id,goal_id,knowledge_area,level,priority) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO UPDATE SET knowledge_area=EXCLUDED.knowledge_area,level=EXCLUDED.level,priority=EXCLUDED.priority`, [gap.id, gap.goal_id, gap.knowledge_area, gap.level, gap.priority]);
      }
      const p = result.collectionPlan;
      await tx.query(
        `INSERT INTO ${t('collection_plans')} (id,user_id,sources,topics,schedule,priorities,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO UPDATE SET sources=EXCLUDED.sources,topics=EXCLUDED.topics,schedule=EXCLUDED.schedule,priorities=EXCLUDED.priorities,updated_at=EXCLUDED.updated_at`,
        [p.id, userId, JSON.stringify(p.sources), JSON.stringify(p.topics), p.schedule, JSON.stringify(p.priorities), p.created_at, p.updated_at],
      );
    });
  }

  async getPlan(userId = 'default'): Promise<CollectionPlan> {
    const result = await this.db.query<any>(`SELECT * FROM ${this.db.table('collection_plans')} WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 1`, [userId]);
    const row = result.rows[0];
    if (!row) {
      const now = nowIso();
      return { id: `default-${userId}`, user_id: userId, sources: ['rss'], topics: [], priorities: [], schedule: '0 * * * *', created_at: now, updated_at: now };
    }
    return { ...row, sources: jsonArray(row.sources), topics: jsonArray(row.topics), priorities: jsonArray(row.priorities), created_at: iso(row.created_at)!, updated_at: iso(row.updated_at)! };
  }

  async upsertSource(source: CollectionSource): Promise<CollectionSource> {
    const result = await this.db.query<any>(
      `INSERT INTO ${this.db.table('collection_sources')} (id,user_id,type,url,name,enabled,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (user_id,type,url) DO UPDATE SET name=EXCLUDED.name,enabled=EXCLUDED.enabled,updated_at=EXCLUDED.updated_at RETURNING *`,
      [source.id, source.user_id, source.type, source.url, source.name, source.enabled, source.created_at, source.updated_at],
    );
    return { ...result.rows[0], created_at: iso(result.rows[0].created_at)!, updated_at: iso(result.rows[0].updated_at)! };
  }

  async getSource(id: string): Promise<CollectionSource | undefined> {
    const result = await this.db.query<any>(`SELECT * FROM ${this.db.table('collection_sources')} WHERE id=$1`, [id]);
    const row = result.rows[0];
    return row ? { ...row, created_at: iso(row.created_at)!, updated_at: iso(row.updated_at)! } : undefined;
  }

  async listSources(userId = 'default', enabledOnly = false): Promise<CollectionSource[]> {
    const result = await this.db.query<any>(`SELECT * FROM ${this.db.table('collection_sources')} WHERE user_id=$1${enabledOnly ? ' AND enabled=TRUE' : ''} ORDER BY created_at`, [userId]);
    return result.rows.map((row) => ({ ...row, created_at: iso(row.created_at)!, updated_at: iso(row.updated_at)! }));
  }

  async collect(items: CollectedItem[], plan: CollectionPlan, userId = 'default'): Promise<{ stored: number; skippedDuplicate: number; items: CloudL0[] }> {
    let stored = 0;
    let skippedDuplicate = 0;
    const accepted: CloudL0[] = [];
    for (const item of items) {
      const hash = contentHash(item.raw_content);
      const record: CloudL0 = {
        id: item.id ?? newId(), user_id: userId, url: item.url, source: item.source, hash,
        summary: summarize(item.raw_content), content_path: null, raw_content: item.raw_content,
        transcript_status: item.transcript_status ?? 'n/a',
        goal_relevance: relevanceScore(`${item.title ?? ''}\n${item.raw_content}`, plan.topics, plan.priorities),
        published_at: item.published_at ?? null, collected_at: nowIso(), distilled_at: null,
      };
      const result = await this.db.query(
        `INSERT INTO ${this.db.table('l0_items')} (id,user_id,url,source,hash,summary,raw_content,transcript_status,goal_relevance,published_at,collected_at,distilled_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NULL) ON CONFLICT (user_id,hash) DO NOTHING RETURNING id`,
        [record.id, userId, record.url, record.source, record.hash, record.summary, record.raw_content, record.transcript_status, record.goal_relevance, record.published_at, record.collected_at],
      );
      if (result.rowCount) { stored += 1; accepted.push(record); } else skippedDuplicate += 1;
    }
    return { stored, skippedDuplicate, items: accepted };
  }

  async listUndistilled(userId = 'default', limit = 200): Promise<CloudL0[]> {
    const result = await this.db.query<any>(`SELECT * FROM ${this.db.table('l0_items')} WHERE user_id=$1 AND distilled_at IS NULL ORDER BY collected_at LIMIT $2`, [userId, limit]);
    return result.rows.map((row) => ({ ...row, published_at: iso(row.published_at), collected_at: iso(row.collected_at)!, distilled_at: iso(row.distilled_at) }));
  }

  async saveDistillation(records: CloudL0[], facts: L1Fact[], scenes: L2Scene[]): Promise<void> {
    const t = (name: string) => this.db.table(name);
    await this.db.transaction(async (tx) => {
      for (const fact of facts) {
        await tx.query(
          `INSERT INTO ${t('l1_facts')} (id,l0_id,content,source_ids,confidence,verified,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (id) DO UPDATE SET content=EXCLUDED.content,source_ids=EXCLUDED.source_ids,confidence=EXCLUDED.confidence,verified=EXCLUDED.verified`,
          [fact.id, fact.l0_id, fact.content, JSON.stringify(fact.source_ids), fact.confidence, fact.verified, fact.created_at],
        );
      }
      for (const scene of scenes) {
        await tx.query(
          `INSERT INTO ${t('l2_scenes')} (id,theme,fact_ids,summary,created_at) VALUES ($1,$2,$3,$4,$5)
           ON CONFLICT (id) DO UPDATE SET fact_ids=EXCLUDED.fact_ids,summary=EXCLUDED.summary`,
          [scene.id, scene.theme, JSON.stringify(scene.fact_ids), scene.summary, scene.created_at],
        );
      }
      for (const record of records) await tx.query(`UPDATE ${t('l0_items')} SET distilled_at=now() WHERE id=$1`, [record.id]);
    });
  }

  async listFacts(userId = 'default'): Promise<L1Fact[]> {
    const result = await this.db.query<any>(
      `SELECT f.* FROM ${this.db.table('l1_facts')} f JOIN ${this.db.table('l0_items')} l0 ON l0.id=f.l0_id WHERE l0.user_id=$1 ORDER BY f.created_at`, [userId],
    );
    return result.rows.map((row) => ({ ...row, source_ids: jsonArray(row.source_ids), created_at: iso(row.created_at)! }));
  }

  async saveGraph(nodes: EntityNode[], edges: EntityEdge[], userId = 'default'): Promise<void> {
    const t = (name: string) => this.db.table(name);
    await this.db.transaction(async (tx) => {
      for (const node of nodes) {
        await tx.query(
          `INSERT INTO ${t('nodes')} (id,user_id,type,name,aliases,source_ids,confidence,goal_relevance,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
           ON CONFLICT (user_id,name) DO UPDATE SET aliases=EXCLUDED.aliases,source_ids=EXCLUDED.source_ids,confidence=GREATEST(${t('nodes')}.confidence,EXCLUDED.confidence),updated_at=EXCLUDED.updated_at`,
          [node.id, userId, node.type, node.name, JSON.stringify(node.aliases), JSON.stringify(node.source_ids), node.confidence, node.goal_relevance, node.created_at, node.updated_at],
        );
      }
      for (const edge of edges) {
        await tx.query(
          `INSERT INTO ${t('edges')} (from_id,to_id,type,source_ids,confidence,created_at) VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (from_id,to_id,type) DO UPDATE SET source_ids=EXCLUDED.source_ids,confidence=GREATEST(${t('edges')}.confidence,EXCLUDED.confidence)`,
          [edge.from_id, edge.to_id, edge.type, JSON.stringify(edge.source_ids), edge.confidence, edge.created_at],
        );
      }
    });
  }

  async saveAssets(drafts: SynthesisDraft[], userId = 'default'): Promise<number> {
    let changed = 0;
    for (const draft of drafts) {
      const content = draft.steps.map((step, index) => `${index + 1}. ${step.text}`).join('\n');
      const result = await this.db.query(
        `INSERT INTO ${this.db.table('assets')} (id,user_id,type,title,goal_id,content,source_ids,version,created_at) VALUES ($1,$2,$3,$4,NULL,$5,$6,1,$7)
         ON CONFLICT (user_id,title) DO UPDATE SET type=EXCLUDED.type,content=EXCLUDED.content,source_ids=EXCLUDED.source_ids,
         version=${this.db.table('assets')}.version+1,created_at=EXCLUDED.created_at
         WHERE ${this.db.table('assets')}.content IS DISTINCT FROM EXCLUDED.content RETURNING id`,
        [newId(), userId, draft.type, draft.title, content, JSON.stringify(draft.source_ids), nowIso()],
      );
      if (result.rowCount) changed += 1;
    }
    return changed;
  }

  async getEmbeddings(facts: L1Fact[], provider: string, model: string): Promise<Map<string, number[]>> {
    if (!facts.length) return new Map();
    const ids = facts.map((fact) => fact.id);
    const result = await this.db.query<any>(`SELECT fact_id,content_hash,vector FROM ${this.db.table('memory_embeddings')} WHERE provider=$1 AND model=$2 AND fact_id=ANY($3::text[])`, [provider, model, ids]);
    const hashes = new Map(facts.map((fact) => [fact.id, contentHash(fact.content)]));
    return new Map(result.rows.filter((row) => row.content_hash === hashes.get(row.fact_id)).map((row) => [row.fact_id, (row.vector as number[]).map(Number)]));
  }

  async upsertEmbedding(item: MemoryEmbedding): Promise<void> {
    await this.db.query(
      `INSERT INTO ${this.db.table('memory_embeddings')} (fact_id,provider,model,content_hash,dimensions,vector,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (fact_id,provider,model) DO UPDATE SET content_hash=EXCLUDED.content_hash,dimensions=EXCLUDED.dimensions,vector=EXCLUDED.vector,updated_at=EXCLUDED.updated_at`,
      [item.fact_id, item.provider, item.model, item.content_hash, item.dimensions, item.vector, item.updated_at],
    );
  }

  async upsertDigest(digest: StoredDailyDigest): Promise<void> {
    await this.db.query(
      `INSERT INTO ${this.db.table('daily_digests')} (id,user_id,digest_date,query,payload,generated_at) VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (user_id,digest_date) DO UPDATE SET id=EXCLUDED.id,query=EXCLUDED.query,payload=EXCLUDED.payload,generated_at=EXCLUDED.generated_at`,
      [digest.id, digest.user_id, digest.digest_date, digest.query, JSON.stringify(digest.payload), digest.generated_at],
    );
  }

  async recordJob(jobKey: string, status: 'success' | 'failed', message: string | null, workerId: string, durationMs: number): Promise<void> {
    await this.db.query(
      `INSERT INTO ${this.db.table('job_runs')} (job_key,last_run_at,status,message,worker_id,duration_ms) VALUES ($1,now(),$2,$3,$4,$5)
       ON CONFLICT (job_key) DO UPDATE SET last_run_at=EXCLUDED.last_run_at,status=EXCLUDED.status,message=EXCLUDED.message,worker_id=EXCLUDED.worker_id,duration_ms=EXCLUDED.duration_ms`,
      [jobKey, status, message, workerId, durationMs],
    );
  }

  async stats(): Promise<Record<string, number>> {
    const names = ['l0_items', 'l1_facts', 'nodes', 'edges', 'assets', 'daily_digests'] as const;
    const output: Record<string, number> = {};
    for (const name of names) {
      const result = await this.db.query<{ count: number }>(`SELECT COUNT(*)::int AS count FROM ${this.db.table(name)}`);
      output[name] = result.rows[0]?.count ?? 0;
    }
    return output;
  }
}
