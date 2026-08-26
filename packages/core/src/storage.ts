import { DatabaseSync } from 'node:sqlite';

/**
 * 存储引擎封装。
 * Phase 0 决策：优先使用 Node 内置 node:sqlite（零原生编译、零运维，契合「本地优先」）。
 * 向量层（sqlite-vec / Chroma / LanceDB）在 Phase 1+ 需要 embedding 时以同一接口接入，
 * 届时可替换为 better-sqlite3（性能/扩展）而不改上层 repo。
 */
const DDL = `
CREATE TABLE IF NOT EXISTS goals (
  id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  deadline TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  parent_id TEXT
);
CREATE TABLE IF NOT EXISTS sub_goals (
  id TEXT PRIMARY KEY,
  goal_id TEXT NOT NULL,
  text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
);
CREATE TABLE IF NOT EXISTS gaps (
  id TEXT PRIMARY KEY,
  goal_id TEXT NOT NULL,
  knowledge_area TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 0,
  priority INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS nodes (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  name TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '[]',
  source_ids TEXT NOT NULL DEFAULT '[]',
  confidence REAL NOT NULL,
  goal_relevance REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS edges (
  from_id TEXT NOT NULL,
  to_id TEXT NOT NULL,
  type TEXT NOT NULL,
  source_ids TEXT NOT NULL DEFAULT '[]',
  confidence REAL NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (from_id, to_id, type)
);
CREATE TABLE IF NOT EXISTS preferences (
  user_id TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, key)
);
CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  goal_id TEXT,
  content TEXT NOT NULL,
  source_ids TEXT NOT NULL DEFAULT '[]',
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS l0_items (
  id TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  source TEXT NOT NULL,
  hash TEXT NOT NULL,
  summary TEXT,
  content_path TEXT,
  transcript_status TEXT NOT NULL DEFAULT 'n/a',
  goal_relevance REAL NOT NULL DEFAULT 0,
  published_at TEXT,
  collected_at TEXT NOT NULL,
  distilled_at TEXT
);
CREATE TABLE IF NOT EXISTS l1_facts (
  id TEXT PRIMARY KEY,
  l0_id TEXT NOT NULL,
  content TEXT NOT NULL,
  source_ids TEXT NOT NULL DEFAULT '[]',
  confidence REAL NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS memory_embeddings (
  fact_id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  dimensions INTEGER NOT NULL,
  vector TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS l2_scenes (
  id TEXT PRIMARY KEY,
  theme TEXT NOT NULL,
  fact_ids TEXT NOT NULL DEFAULT '[]',
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS l3_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  identity TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT '',
  tech_stack TEXT NOT NULL DEFAULT '[]',
  tone TEXT NOT NULL DEFAULT 'auto',
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS collection_plans (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  sources TEXT NOT NULL DEFAULT '[]',
  topics TEXT NOT NULL DEFAULT '[]',
  schedule TEXT NOT NULL DEFAULT '0 * * * *',
  priorities TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS graph_log (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  action TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS feedback (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  kind TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS collection_sources (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  type TEXT NOT NULL,
  url TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, type, url)
);
CREATE TABLE IF NOT EXISTS daily_digests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  digest_date TEXT NOT NULL,
  query TEXT NOT NULL,
  payload TEXT NOT NULL,
  generated_at TEXT NOT NULL,
  UNIQUE (user_id, digest_date)
);
CREATE TABLE IF NOT EXISTS job_runs (
  job_key TEXT PRIMARY KEY,
  last_run_at TEXT NOT NULL,
  status TEXT NOT NULL,
  message TEXT
);
CREATE TABLE IF NOT EXISTS content_projects (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  signal TEXT NOT NULL,
  title TEXT NOT NULL,
  topic_key TEXT NOT NULL,
  status TEXT NOT NULL,
  route_type TEXT NOT NULL DEFAULT 'research',
  platform TEXT NOT NULL DEFAULT '',
  audience TEXT NOT NULL DEFAULT '',
  format TEXT NOT NULL DEFAULT 'article',
  core_judgment TEXT NOT NULL DEFAULT '',
  research_pack TEXT NOT NULL DEFAULT '{}',
  outline TEXT NOT NULL DEFAULT '[]',
  production_checklist TEXT NOT NULL DEFAULT '[]',
  next_action TEXT NOT NULL DEFAULT '{}',
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  published_at TEXT
);
CREATE TABLE IF NOT EXISTS activity_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  project_id TEXT NOT NULL,
  type TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  reverted_at TEXT
);
CREATE TABLE IF NOT EXISTS personalization_snapshots (
  user_id TEXT PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 1,
  state TEXT NOT NULL DEFAULT '{}',
  source_event_ids TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_l0_collected_at ON l0_items(collected_at);
CREATE INDEX IF NOT EXISTS idx_l0_distilled_at ON l0_items(distilled_at);
CREATE INDEX IF NOT EXISTS idx_l1_l0_id ON l1_facts(l0_id);
CREATE INDEX IF NOT EXISTS idx_embeddings_model ON memory_embeddings(provider, model);
CREATE INDEX IF NOT EXISTS idx_sources_enabled ON collection_sources(user_id, enabled);
CREATE INDEX IF NOT EXISTS idx_content_projects_user_status ON content_projects(user_id, status, updated_at);
CREATE INDEX IF NOT EXISTS idx_activity_events_project ON activity_events(project_id, created_at);
CREATE INDEX IF NOT EXISTS idx_activity_events_user ON activity_events(user_id, created_at);
`;

export class Database {
  private db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
  }

  exec(sql: string): void {
    this.db.exec(sql);
  }

  run(sql: string, ...params: any[]): void {
    this.db.prepare(sql).run(...params);
  }

  get<T>(sql: string, ...params: any[]): T | undefined {
    return this.db.prepare(sql).get(...params) as unknown as T | undefined;
  }

  all<T>(sql: string, ...params: any[]): T[] {
    return this.db.prepare(sql).all(...params) as unknown as T[];
  }

  createTables(): void {
    this.exec(DDL);
    // 兼容旧数据库：CREATE TABLE IF NOT EXISTS 不会补新增列。
    const columns = this.all<{ name: string }>('PRAGMA table_info(l0_items)').map((r) => r.name);
    if (!columns.includes('published_at')) {
      this.exec('ALTER TABLE l0_items ADD COLUMN published_at TEXT');
    }
  }

  close(): void {
    this.db.close();
  }
}
