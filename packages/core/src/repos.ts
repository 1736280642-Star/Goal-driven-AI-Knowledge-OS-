import { Database } from './storage';
import { newId, nowIso } from './util';
import type {
  Goal, EntityNode, EntityEdge, L0Item, L1Fact, SubGoal, Gap, L3Profile,
  CollectionPlan, L2Scene, Asset, CollectionSource, StoredDailyDigest, JobRun, MemoryEmbedding,
  ContentProject, ContentProjectStatus, ActivityEvent, PersonalizationSnapshot,
} from './schema';

/**
 * 类型化仓储层。
 * Phase 0 实现验收所需的最小集（Goal / Node / Edge / L0 / L1），
 * 其余表（sub_goals / gaps / assets / l2_scenes / l3_profiles）的 DDL 已建，
 * repo 随其消费方（Phase 1/2 的 collector/distiller/graph/synthesizer）补齐。
 * 数组字段（aliases / source_ids / fact_ids / tech_stack）以 JSON TEXT 存储，读写时序列化。
 */

const toJson = (x: unknown[]): string => JSON.stringify(x);
const fromJson = (x: string | null | undefined): string[] => {
  if (!x) return [];
  try {
    const v = JSON.parse(x);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

const fromJsonValue = <T>(x: string | null | undefined, fallback: T): T => {
  if (!x) return fallback;
  try {
    return JSON.parse(x) as T;
  } catch {
    return fallback;
  }
};

export class GoalRepo {
  constructor(private db: Database) {}

  insert(g: Goal): void {
    this.db.run(
      'INSERT OR REPLACE INTO goals (id, text, deadline, status, parent_id) VALUES (?, ?, ?, ?, ?)',
      g.id, g.text, g.deadline ?? null, g.status, g.parent_id ?? null,
    );
  }

  list(): Goal[] {
    return this.db.all<Goal>('SELECT id, text, deadline, status, parent_id FROM goals ORDER BY id');
  }

  get(id: string): Goal | undefined {
    return this.db.get<Goal>('SELECT id, text, deadline, status, parent_id FROM goals WHERE id = ?', id);
  }

  updateStatus(id: string, status: 'active' | 'done' | 'paused'): void {
    this.db.run('UPDATE goals SET status = ? WHERE id = ?', status, id);
  }

  pauseAllActive(): void {
    this.db.run("UPDATE goals SET status = 'paused' WHERE status = 'active'");
  }

  getActive(): Goal | undefined {
    return this.db.get<Goal>("SELECT id, text, deadline, status, parent_id FROM goals WHERE status = 'active' ORDER BY rowid DESC LIMIT 1");
  }
}

export class NodeRepo {
  constructor(private db: Database) {}

  insert(n: EntityNode): void {
    this.db.run(
      'INSERT OR REPLACE INTO nodes (id, type, name, aliases, source_ids, confidence, goal_relevance, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      n.id, n.type, n.name, toJson(n.aliases), toJson(n.source_ids), n.confidence, n.goal_relevance, n.created_at, n.updated_at,
    );
  }

  list(): EntityNode[] {
    return this.db.all<any>('SELECT * FROM nodes ORDER BY name').map((r) => ({
      ...r,
      aliases: fromJson(r.aliases),
      source_ids: fromJson(r.source_ids),
    }));
  }

  get(id: string): EntityNode | undefined {
    const r = this.db.get<any>('SELECT * FROM nodes WHERE id = ?', id);
    if (!r) return undefined;
    return { ...r, aliases: fromJson(r.aliases), source_ids: fromJson(r.source_ids) };
  }

  findByName(name: string): EntityNode | undefined {
    const r = this.db.get<any>('SELECT * FROM nodes WHERE name = ?', name);
    if (!r) return undefined;
    return { ...r, aliases: fromJson(r.aliases), source_ids: fromJson(r.source_ids) };
  }
}

export class EdgeRepo {
  constructor(private db: Database) {}

  insert(e: EntityEdge): void {
    this.db.run(
      'INSERT OR REPLACE INTO edges (from_id, to_id, type, source_ids, confidence, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      e.from_id, e.to_id, e.type, toJson(e.source_ids), e.confidence, e.created_at,
    );
  }

  list(): EntityEdge[] {
    return this.db.all<any>('SELECT * FROM edges').map((r) => ({ ...r, source_ids: fromJson(r.source_ids) }));
  }

  find(fromId: string, toId: string, type: string): EntityEdge | undefined {
    const r = this.db.get<any>('SELECT * FROM edges WHERE from_id = ? AND to_id = ? AND type = ?', fromId, toId, type);
    if (!r) return undefined;
    return { ...r, source_ids: fromJson(r.source_ids) };
  }

  listByNode(nodeId: string): EntityEdge[] {
    return this.db.all<any>('SELECT * FROM edges WHERE from_id = ? OR to_id = ?', nodeId, nodeId)
      .map((r) => ({ ...r, source_ids: fromJson(r.source_ids) }));
  }
}

export class L0Repo {
  constructor(private db: Database) {}

  insert(item: L0Item): void {
    this.db.run(
      'INSERT OR REPLACE INTO l0_items (id, url, source, hash, summary, content_path, transcript_status, goal_relevance, published_at, collected_at, distilled_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      item.id, item.url, item.source, item.hash, item.summary ?? null, item.content_path ?? null, item.transcript_status, item.goal_relevance, item.published_at ?? null, item.collected_at, item.distilled_at ?? null,
    );
  }

  list(): L0Item[] {
    return this.db.all<L0Item>('SELECT * FROM l0_items ORDER BY collected_at DESC');
  }

  findByHash(hash: string): L0Item | undefined {
    return this.db.get<L0Item>('SELECT * FROM l0_items WHERE hash = ?', hash);
  }

  findByUrl(url: string): L0Item | undefined {
    return this.db.get<L0Item>('SELECT * FROM l0_items WHERE url = ?', url);
  }

  listBySource(source: string): L0Item[] {
    return this.db.all<L0Item>('SELECT * FROM l0_items WHERE source = ? ORDER BY collected_at DESC', source);
  }

  listUndistilled(): L0Item[] {
    return this.db.all<L0Item>('SELECT * FROM l0_items WHERE distilled_at IS NULL ORDER BY collected_at ASC');
  }

  markDistilled(id: string, ts?: string): void {
    this.db.run('UPDATE l0_items SET distilled_at = ? WHERE id = ?', ts ?? nowIso(), id);
  }

  markUndistilled(id: string): void {
    this.db.run('UPDATE l0_items SET distilled_at = NULL WHERE id = ?', id);
  }
}

export class L1Repo {
  constructor(private db: Database) {}

  insert(f: L1Fact): void {
    this.db.run(
      'INSERT OR REPLACE INTO l1_facts (id, l0_id, content, source_ids, confidence, verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      f.id, f.l0_id, f.content, toJson(f.source_ids), f.confidence, f.verified ? 1 : 0, f.created_at,
    );
  }

  list(): L1Fact[] {
    return this.db.all<any>('SELECT * FROM l1_facts').map((r) => ({
      ...r,
      source_ids: fromJson(r.source_ids),
      verified: !!r.verified,
    }));
  }

  get(id: string): L1Fact | undefined {
    const r = this.db.get<any>('SELECT * FROM l1_facts WHERE id = ?', id);
    if (!r) return undefined;
    return { ...r, source_ids: fromJson(r.source_ids), verified: !!r.verified };
  }

  updateContent(id: string, content: string): void {
    this.db.run('UPDATE l1_facts SET content = ? WHERE id = ?', content, id);
  }

  markVerified(id: string, verified: boolean): void {
    this.db.run('UPDATE l1_facts SET verified = ? WHERE id = ?', verified ? 1 : 0, id);
  }

  listByL0(l0Id: string): L1Fact[] {
    return this.db.all<any>('SELECT * FROM l1_facts WHERE l0_id = ? ORDER BY created_at ASC', l0Id).map((r) => ({
      ...r,
      source_ids: fromJson(r.source_ids),
      verified: !!r.verified,
    }));
  }
}

export class MemoryEmbeddingRepo {
  constructor(private db: Database) {}

  upsert(item: MemoryEmbedding): void {
    this.db.run(
      `INSERT INTO memory_embeddings (fact_id, provider, model, content_hash, dimensions, vector, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(fact_id) DO UPDATE SET
         provider = excluded.provider, model = excluded.model, content_hash = excluded.content_hash,
         dimensions = excluded.dimensions, vector = excluded.vector, updated_at = excluded.updated_at`,
      item.fact_id, item.provider, item.model, item.content_hash, item.dimensions, JSON.stringify(item.vector), item.updated_at,
    );
  }

  get(factId: string): MemoryEmbedding | undefined {
    const row = this.db.get<any>('SELECT * FROM memory_embeddings WHERE fact_id = ?', factId);
    if (!row) return undefined;
    try {
      return { ...row, vector: JSON.parse(row.vector) as number[] };
    } catch {
      return undefined;
    }
  }

  list(): MemoryEmbedding[] {
    return this.db.all<any>('SELECT * FROM memory_embeddings ORDER BY fact_id').flatMap((row) => {
      try {
        return [{ ...row, vector: JSON.parse(row.vector) as number[] }];
      } catch {
        return [];
      }
    });
  }
}

export class SubGoalRepo {
  constructor(private db: Database) {}

  insert(s: SubGoal): void {
    this.db.run(
      'INSERT OR REPLACE INTO sub_goals (id, goal_id, text, status) VALUES (?, ?, ?, ?)',
      s.id, s.goal_id, s.text, s.status,
    );
  }

  listByGoal(goalId: string): SubGoal[] {
    return this.db.all<SubGoal>('SELECT id, goal_id, text, status FROM sub_goals WHERE goal_id = ? ORDER BY id', goalId);
  }
}

export class GapRepo {
  constructor(private db: Database) {}

  insert(g: Gap): void {
    this.db.run(
      'INSERT OR REPLACE INTO gaps (id, goal_id, knowledge_area, level, priority) VALUES (?, ?, ?, ?, ?)',
      g.id, g.goal_id, g.knowledge_area, g.level, g.priority,
    );
  }

  listByGoal(goalId: string): Gap[] {
    return this.db.all<Gap>('SELECT id, goal_id, knowledge_area, level, priority FROM gaps WHERE goal_id = ? ORDER BY priority DESC', goalId);
  }
}

export class L3ProfileRepo {
  constructor(private db: Database) {}

  insert(p: L3Profile): void {
    this.db.run(
      'INSERT OR REPLACE INTO l3_profiles (id, user_id, identity, level, tech_stack, tone, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      p.id, p.user_id, p.identity, p.level, toJson(p.tech_stack), p.tone, p.updated_at,
    );
  }

  getByUser(userId: string): L3Profile | undefined {
    const r = this.db.get<any>('SELECT * FROM l3_profiles WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1', userId);
    if (!r) return undefined;
    return { ...r, tech_stack: fromJson(r.tech_stack) };
  }
}

export class CollectionPlanRepo {
  constructor(private db: Database) {}

  insert(p: CollectionPlan): void {
    this.db.run(
      'INSERT OR REPLACE INTO collection_plans (id, user_id, sources, topics, schedule, priorities, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      p.id, p.user_id, toJson(p.sources), toJson(p.topics), p.schedule, toJson(p.priorities), p.created_at, p.updated_at,
    );
  }

  getByUser(userId: string): CollectionPlan | undefined {
    const r = this.db.get<any>('SELECT * FROM collection_plans WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1', userId);
    if (!r) return undefined;
    return { ...r, sources: fromJson(r.sources), topics: fromJson(r.topics), priorities: fromJson(r.priorities) };
  }
}

export class L2Repo {
  constructor(private db: Database) {}

  insert(s: L2Scene): void {
    this.db.run(
      'INSERT OR REPLACE INTO l2_scenes (id, theme, fact_ids, summary, created_at) VALUES (?, ?, ?, ?, ?)',
      s.id, s.theme, toJson(s.fact_ids), s.summary, s.created_at,
    );
  }

  list(): L2Scene[] {
    return this.db.all<any>('SELECT * FROM l2_scenes ORDER BY created_at ASC').map((r) => ({ ...r, fact_ids: fromJson(r.fact_ids) }));
  }
}

export class AssetRepo {
  constructor(private db: Database) {}

  insert(a: Asset): void {
    this.db.run(
      'INSERT OR REPLACE INTO assets (id, type, title, goal_id, content, source_ids, version, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      a.id, a.type, a.title, a.goal_id ?? null, a.content, toJson(a.source_ids), a.version, a.created_at,
    );
  }

  list(): Asset[] {
    return this.db.all<any>('SELECT * FROM assets ORDER BY created_at DESC').map((r) => ({ ...r, source_ids: fromJson(r.source_ids) }));
  }

  findByTitle(title: string): Asset | undefined {
    const r = this.db.get<any>('SELECT * FROM assets WHERE title = ? ORDER BY version DESC LIMIT 1', title);
    if (!r) return undefined;
    return { ...r, source_ids: fromJson(r.source_ids) };
  }

  listByGoal(goalId: string): Asset[] {
    return this.db.all<any>('SELECT * FROM assets WHERE goal_id = ? ORDER BY version DESC', goalId)
      .map((r) => ({ ...r, source_ids: fromJson(r.source_ids) }));
  }
}

export class GraphLogRepo {
  constructor(private db: Database) {}

  /** append-only 图谱变更日志（不可覆盖，只追加）。 */
  append(entityType: string, action: string, payload: unknown): void {
    this.db.run(
      'INSERT INTO graph_log (id, entity_type, action, payload, created_at) VALUES (?, ?, ?, ?, ?)',
      newId(), entityType, action, JSON.stringify(payload), nowIso(),
    );
  }

  list(): Array<{ id: string; entity_type: string; action: string; payload: string; created_at: string }> {
    return this.db.all('SELECT * FROM graph_log ORDER BY created_at ASC');
  }
}

export interface FeedbackRecord {
  id: string;
  user_id: string;
  kind: string;
  target_type: string;
  target_id: string;
  note: string | null;
  created_at: string;
}

export class FeedbackRepo {
  constructor(private db: Database) {}

  append(r: FeedbackRecord): void {
    this.db.run(
      'INSERT INTO feedback (id, user_id, kind, target_type, target_id, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      r.id, r.user_id, r.kind, r.target_type, r.target_id, r.note ?? null, r.created_at,
    );
  }

  listByUser(userId: string): FeedbackRecord[] {
    return this.db.all<FeedbackRecord>('SELECT * FROM feedback WHERE user_id = ? ORDER BY created_at ASC', userId);
  }

  listByTarget(targetType: string, targetId: string): FeedbackRecord[] {
    return this.db.all<FeedbackRecord>('SELECT * FROM feedback WHERE target_type = ? AND target_id = ? ORDER BY created_at ASC', targetType, targetId);
  }
}

export class CollectionSourceRepo {
  constructor(private db: Database) {}

  upsert(s: CollectionSource): void {
    this.db.run(
      `INSERT INTO collection_sources (id, user_id, type, url, name, enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, type, url) DO UPDATE SET
         name = excluded.name, enabled = excluded.enabled, updated_at = excluded.updated_at`,
      s.id, s.user_id, s.type, s.url, s.name, s.enabled ? 1 : 0, s.created_at, s.updated_at,
    );
  }

  list(userId = 'default', enabledOnly = false): CollectionSource[] {
    const sql = enabledOnly
      ? 'SELECT * FROM collection_sources WHERE user_id = ? AND enabled = 1 ORDER BY created_at ASC'
      : 'SELECT * FROM collection_sources WHERE user_id = ? ORDER BY created_at ASC';
    return this.db.all<any>(sql, userId).map((r) => ({ ...r, enabled: !!r.enabled }));
  }

  setEnabled(id: string, enabled: boolean): void {
    this.db.run('UPDATE collection_sources SET enabled = ?, updated_at = ? WHERE id = ?', enabled ? 1 : 0, nowIso(), id);
  }
}

export class DailyDigestRepo {
  constructor(private db: Database) {}

  upsert(d: StoredDailyDigest): void {
    this.db.run(
      `INSERT INTO daily_digests (id, user_id, digest_date, query, payload, generated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, digest_date) DO UPDATE SET
         id = excluded.id, query = excluded.query, payload = excluded.payload, generated_at = excluded.generated_at`,
      d.id, d.user_id, d.digest_date, d.query, JSON.stringify(d.payload), d.generated_at,
    );
  }

  latest(userId = 'default'): StoredDailyDigest | undefined {
    const r = this.db.get<any>('SELECT * FROM daily_digests WHERE user_id = ? ORDER BY digest_date DESC, generated_at DESC LIMIT 1', userId);
    if (!r) return undefined;
    return { ...r, payload: JSON.parse(r.payload) };
  }

  getByDate(date: string, userId = 'default'): StoredDailyDigest | undefined {
    const r = this.db.get<any>('SELECT * FROM daily_digests WHERE user_id = ? AND digest_date = ?', userId, date);
    if (!r) return undefined;
    return { ...r, payload: JSON.parse(r.payload) };
  }
}

export class JobRunRepo {
  constructor(private db: Database) {}

  get(jobKey: string): JobRun | undefined {
    return this.db.get<JobRun>('SELECT job_key, last_run_at, status, message FROM job_runs WHERE job_key = ?', jobKey);
  }

  set(run: JobRun): void {
    this.db.run(
      `INSERT INTO job_runs (job_key, last_run_at, status, message) VALUES (?, ?, ?, ?)
       ON CONFLICT(job_key) DO UPDATE SET last_run_at = excluded.last_run_at, status = excluded.status, message = excluded.message`,
      run.job_key, run.last_run_at, run.status, run.message,
    );
  }
}

export class ContentProjectRepo {
  constructor(private db: Database) {}

  upsert(project: ContentProject): void {
    this.db.run(
      `INSERT INTO content_projects (
        id, user_id, signal, title, topic_key, status, route_type, platform, audience, format,
        core_judgment, research_pack, outline, production_checklist, next_action, version,
        created_at, updated_at, published_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        signal = excluded.signal, title = excluded.title, topic_key = excluded.topic_key,
        status = excluded.status, route_type = excluded.route_type, platform = excluded.platform,
        audience = excluded.audience, format = excluded.format, core_judgment = excluded.core_judgment,
        research_pack = excluded.research_pack, outline = excluded.outline,
        production_checklist = excluded.production_checklist, next_action = excluded.next_action,
        version = excluded.version, updated_at = excluded.updated_at, published_at = excluded.published_at`,
      project.id, project.user_id, project.signal, project.title, project.topic_key, project.status,
      project.route_type, project.platform, project.audience, project.format, project.core_judgment,
      JSON.stringify(project.research_pack), JSON.stringify(project.outline),
      JSON.stringify(project.production_checklist), JSON.stringify(project.next_action), project.version,
      project.created_at, project.updated_at, project.published_at,
    );
  }

  get(id: string): ContentProject | undefined {
    const row = this.db.get<any>('SELECT * FROM content_projects WHERE id = ?', id);
    return row ? this.hydrate(row) : undefined;
  }

  list(userId = 'default'): ContentProject[] {
    return this.db.all<any>('SELECT * FROM content_projects WHERE user_id = ? ORDER BY updated_at DESC', userId)
      .map((row) => this.hydrate(row));
  }

  getActive(userId = 'default'): ContentProject | undefined {
    const row = this.db.get<any>(
      `SELECT * FROM content_projects
       WHERE user_id = ? AND status IN ('researching', 'ready_to_create', 'producing', 'blocked')
       ORDER BY updated_at DESC LIMIT 1`,
      userId,
    );
    return row ? this.hydrate(row) : undefined;
  }

  listCaptured(userId = 'default'): ContentProject[] {
    return this.db.all<any>(
      "SELECT * FROM content_projects WHERE user_id = ? AND status = 'captured' ORDER BY created_at ASC",
      userId,
    ).map((row) => this.hydrate(row));
  }

  updateStatus(id: string, status: ContentProjectStatus, nextAction: ContentProject['next_action'], publishedAt: string | null = null): void {
    this.db.run(
      'UPDATE content_projects SET status = ?, next_action = ?, version = version + 1, updated_at = ?, published_at = COALESCE(?, published_at) WHERE id = ?',
      status, JSON.stringify(nextAction), nowIso(), publishedAt, id,
    );
  }

  private hydrate(row: any): ContentProject {
    return {
      ...row,
      research_pack: fromJsonValue(row.research_pack, { claims: [], conflicts: [], missing_evidence: [], source_ids: [] }),
      outline: fromJsonValue(row.outline, []),
      production_checklist: fromJsonValue(row.production_checklist, []),
      next_action: fromJsonValue(row.next_action, { kind: 'wait', label: '等待处理', reason: '' }),
    } as ContentProject;
  }
}

export class ActivityEventRepo {
  constructor(private db: Database) {}

  append(event: ActivityEvent): void {
    this.db.run(
      'INSERT INTO activity_events (id, user_id, project_id, type, payload, created_at, reverted_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      event.id, event.user_id, event.project_id, event.type, JSON.stringify(event.payload), event.created_at, event.reverted_at,
    );
  }

  get(id: string): ActivityEvent | undefined {
    const row = this.db.get<any>('SELECT * FROM activity_events WHERE id = ?', id);
    return row ? this.hydrate(row) : undefined;
  }

  listByUser(userId = 'default', includeReverted = false): ActivityEvent[] {
    const sql = includeReverted
      ? 'SELECT * FROM activity_events WHERE user_id = ? ORDER BY created_at ASC, rowid ASC'
      : 'SELECT * FROM activity_events WHERE user_id = ? AND reverted_at IS NULL ORDER BY created_at ASC, rowid ASC';
    return this.db.all<any>(sql, userId).map((row) => this.hydrate(row));
  }

  listByProject(projectId: string, includeReverted = false): ActivityEvent[] {
    const sql = includeReverted
      ? 'SELECT * FROM activity_events WHERE project_id = ? ORDER BY created_at ASC, rowid ASC'
      : 'SELECT * FROM activity_events WHERE project_id = ? AND reverted_at IS NULL ORDER BY created_at ASC, rowid ASC';
    return this.db.all<any>(sql, projectId).map((row) => this.hydrate(row));
  }

  revert(id: string, at = nowIso()): void {
    this.db.run('UPDATE activity_events SET reverted_at = ? WHERE id = ? AND reverted_at IS NULL', at, id);
  }

  private hydrate(row: any): ActivityEvent {
    return { ...row, payload: fromJsonValue(row.payload, {}) } as ActivityEvent;
  }
}

export class PersonalizationSnapshotRepo {
  constructor(private db: Database) {}

  upsert(snapshot: PersonalizationSnapshot): void {
    this.db.run(
      `INSERT INTO personalization_snapshots (user_id, version, state, source_event_ids, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET version = excluded.version, state = excluded.state,
         source_event_ids = excluded.source_event_ids, updated_at = excluded.updated_at`,
      snapshot.user_id, snapshot.version, JSON.stringify(snapshot.state),
      JSON.stringify(snapshot.source_event_ids), snapshot.updated_at,
    );
  }

  get(userId = 'default'): PersonalizationSnapshot | undefined {
    const row = this.db.get<any>('SELECT * FROM personalization_snapshots WHERE user_id = ?', userId);
    if (!row) return undefined;
    return {
      ...row,
      state: fromJsonValue(row.state, {
        topic_affinity: {}, format_affinity: {}, evidence_threshold: 0.7,
        recent_published_topics: [], production_bottlenecks: {},
      }),
      source_event_ids: fromJsonValue(row.source_event_ids, []),
    } as PersonalizationSnapshot;
  }
}
