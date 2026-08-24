import { Pool, type PoolClient, type PoolConfig, type QueryResultRow } from 'pg';

export interface SqlExecutor {
  query<T extends QueryResultRow = QueryResultRow>(sql: string, values?: unknown[]): Promise<{ rows: T[]; rowCount: number | null }>;
}

function assertIdentifier(value: string): string {
  if (!/^[a-z_][a-z0-9_]*$/i.test(value)) throw new Error(`Invalid PostgreSQL identifier: ${value}`);
  return value;
}

export function quoteIdentifier(value: string): string {
  return `"${assertIdentifier(value)}"`;
}

/** PostgreSQL 连接与事务边界；连接串只在 pg Pool 内部使用，不写日志。 */
export class PostgresDatabase implements SqlExecutor {
  readonly schema: string;
  private readonly pool: Pool;

  constructor(connectionString: string, options: { schema?: string; max?: number; applicationName?: string } = {}) {
    if (!connectionString) throw new Error('PostgreSQL connection string is required');
    this.schema = assertIdentifier(options.schema ?? 'knowledge_os');
    const config: PoolConfig = {
      connectionString,
      max: options.max ?? 10,
      application_name: options.applicationName ?? 'dsh-ai-knowledge-os',
    };
    this.pool = new Pool(config);
  }

  query<T extends QueryResultRow = QueryResultRow>(sql: string, values: unknown[] = []): Promise<{ rows: T[]; rowCount: number | null }> {
    return this.pool.query<T>(sql, values);
  }

  table(name: string): string {
    return `${quoteIdentifier(this.schema)}.${quoteIdentifier(name)}`;
  }

  async transaction<T>(fn: (client: SqlExecutor) => Promise<T>): Promise<T> {
    const client: PoolClient = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client as unknown as SqlExecutor);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async healthCheck(): Promise<{ ok: boolean; latencyMs: number }> {
    const started = Date.now();
    await this.query('SELECT 1');
    return { ok: true, latencyMs: Date.now() - started };
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
