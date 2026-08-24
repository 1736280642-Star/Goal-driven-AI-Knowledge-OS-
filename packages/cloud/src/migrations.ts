import { PostgresDatabase, quoteIdentifier } from './database';

export const CLOUD_SCHEMA_VERSION = 1;

function ddl(schema: string): string {
  const s = quoteIdentifier(schema);
  return `
CREATE TABLE IF NOT EXISTS ${s}.goals (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, text TEXT NOT NULL, deadline TEXT,
  status TEXT NOT NULL DEFAULT 'active', parent_id TEXT
);
CREATE TABLE IF NOT EXISTS ${s}.sub_goals (
  id TEXT PRIMARY KEY, goal_id TEXT NOT NULL REFERENCES ${s}.goals(id) ON DELETE CASCADE,
  text TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active'
);
CREATE TABLE IF NOT EXISTS ${s}.gaps (
  id TEXT PRIMARY KEY, goal_id TEXT NOT NULL REFERENCES ${s}.goals(id) ON DELETE CASCADE,
  knowledge_area TEXT NOT NULL, level INTEGER NOT NULL DEFAULT 0, priority INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS ${s}.l3_profiles (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, identity TEXT NOT NULL, level TEXT NOT NULL DEFAULT '',
  tech_stack JSONB NOT NULL DEFAULT '[]', tone TEXT NOT NULL DEFAULT 'auto', updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS cloud_profiles_user_idx ON ${s}.l3_profiles(user_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS ${s}.collection_plans (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, sources JSONB NOT NULL DEFAULT '[]', topics JSONB NOT NULL DEFAULT '[]',
  schedule TEXT NOT NULL DEFAULT '0 * * * *', priorities JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS cloud_plans_user_idx ON ${s}.collection_plans(user_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS ${s}.collection_sources (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, type TEXT NOT NULL CHECK (type IN ('rss')), url TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '', enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL,
  UNIQUE (user_id, type, url)
);
CREATE INDEX IF NOT EXISTS cloud_sources_enabled_idx ON ${s}.collection_sources(user_id, enabled);
CREATE TABLE IF NOT EXISTS ${s}.l0_items (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, url TEXT NOT NULL, source TEXT NOT NULL, hash TEXT NOT NULL,
  summary TEXT, raw_content TEXT NOT NULL, transcript_status TEXT NOT NULL DEFAULT 'n/a',
  goal_relevance DOUBLE PRECISION NOT NULL DEFAULT 0, published_at TIMESTAMPTZ,
  collected_at TIMESTAMPTZ NOT NULL, distilled_at TIMESTAMPTZ,
  UNIQUE (user_id, hash)
);
CREATE INDEX IF NOT EXISTS cloud_l0_undistilled_idx ON ${s}.l0_items(user_id, collected_at) WHERE distilled_at IS NULL;
CREATE TABLE IF NOT EXISTS ${s}.l1_facts (
  id TEXT PRIMARY KEY, l0_id TEXT NOT NULL REFERENCES ${s}.l0_items(id) ON DELETE CASCADE,
  content TEXT NOT NULL, source_ids JSONB NOT NULL DEFAULT '[]', confidence DOUBLE PRECISION NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS cloud_l1_l0_idx ON ${s}.l1_facts(l0_id);
CREATE TABLE IF NOT EXISTS ${s}.memory_embeddings (
  fact_id TEXT NOT NULL REFERENCES ${s}.l1_facts(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, model TEXT NOT NULL, content_hash TEXT NOT NULL,
  dimensions INTEGER NOT NULL, vector DOUBLE PRECISION[] NOT NULL, updated_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (fact_id, provider, model)
);
CREATE TABLE IF NOT EXISTS ${s}.l2_scenes (
  id TEXT PRIMARY KEY, theme TEXT NOT NULL, fact_ids JSONB NOT NULL DEFAULT '[]',
  summary TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS ${s}.nodes (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, type TEXT NOT NULL, name TEXT NOT NULL, aliases JSONB NOT NULL DEFAULT '[]',
  source_ids JSONB NOT NULL DEFAULT '[]', confidence DOUBLE PRECISION NOT NULL,
  goal_relevance DOUBLE PRECISION NOT NULL DEFAULT 0, created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL,
  UNIQUE (user_id, name)
);
CREATE TABLE IF NOT EXISTS ${s}.edges (
  from_id TEXT NOT NULL REFERENCES ${s}.nodes(id) ON DELETE CASCADE,
  to_id TEXT NOT NULL REFERENCES ${s}.nodes(id) ON DELETE CASCADE, type TEXT NOT NULL,
  source_ids JSONB NOT NULL DEFAULT '[]', confidence DOUBLE PRECISION NOT NULL, created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (from_id, to_id, type)
);
CREATE TABLE IF NOT EXISTS ${s}.assets (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, type TEXT NOT NULL, title TEXT NOT NULL,
  goal_id TEXT, content TEXT NOT NULL, source_ids JSONB NOT NULL DEFAULT '[]',
  version INTEGER NOT NULL DEFAULT 1, created_at TIMESTAMPTZ NOT NULL,
  UNIQUE (user_id, title)
);
CREATE TABLE IF NOT EXISTS ${s}.preferences (
  user_id TEXT NOT NULL, key TEXT NOT NULL, value JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (user_id, key)
);
CREATE TABLE IF NOT EXISTS ${s}.feedback (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, target_type TEXT NOT NULL,
  target_id TEXT NOT NULL, note TEXT, created_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS ${s}.daily_digests (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, digest_date DATE NOT NULL, query TEXT NOT NULL,
  payload JSONB NOT NULL, generated_at TIMESTAMPTZ NOT NULL, UNIQUE (user_id, digest_date)
);
CREATE TABLE IF NOT EXISTS ${s}.graph_log (
  id TEXT PRIMARY KEY, entity_type TEXT NOT NULL, action TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}', created_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS ${s}.job_runs (
  job_key TEXT PRIMARY KEY, last_run_at TIMESTAMPTZ NOT NULL, status TEXT NOT NULL,
  message TEXT, worker_id TEXT, duration_ms INTEGER
);`;
}

/** 并发安全迁移：事务级 advisory lock 保证多个实例只执行一次。 */
export async function migrateCloudSchema(db: PostgresDatabase, schema = 'knowledge_os'): Promise<number> {
  const s = quoteIdentifier(schema);
  return db.transaction(async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`dsh-ai-knowledge-os:${schema}:migrations`]);
    await tx.query(`CREATE SCHEMA IF NOT EXISTS ${s}`);
    await tx.query(`CREATE TABLE IF NOT EXISTS ${s}.schema_migrations (version INTEGER PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    const current = await tx.query<{ version: number }>(`SELECT COALESCE(MAX(version), 0)::int AS version FROM ${s}.schema_migrations`);
    const version = current.rows[0]?.version ?? 0;
    if (version < 1) {
      await tx.query(ddl(schema));
      await tx.query(`INSERT INTO ${s}.schema_migrations(version) VALUES (1) ON CONFLICT DO NOTHING`);
    }
    return CLOUD_SCHEMA_VERSION;
  });
}

export function cloudSchemaSql(schema = 'knowledge_os'): string {
  return ddl(schema);
}
