import { randomUUID } from 'node:crypto';
import { PgBoss, type QueueStats } from 'pg-boss';
import { CloudKnowledgePipeline } from './pipeline';

export const CLOUD_QUEUES = {
  collect: 'knowledge-collect-source',
  scanSources: 'knowledge-scan-sources',
  refresh: 'knowledge-refresh',
  digest: 'knowledge-daily-digest',
  deadLetter: 'knowledge-dead-letter',
} as const;

type CollectJob = { sourceId: string };
type ScanSourcesJob = { userId?: string };
type RefreshJob = { userId?: string };
type DigestJob = { userId?: string; query?: string; date?: string };

export interface DistributedJobsOptions {
  queueSchema?: string;
  localConcurrency?: number;
  onError?: (error: Error) => void;
}

/** pg-boss 分布式任务面：数据库抢占、单例键、重试、死信与运行记录。 */
export class DistributedKnowledgeJobs {
  private readonly boss: PgBoss;
  private readonly workerId = randomUUID();
  private readonly localConcurrency: number;
  private started = false;

  constructor(connectionString: string, readonly pipeline: CloudKnowledgePipeline, options: DistributedJobsOptions = {}) {
    this.localConcurrency = options.localConcurrency ?? 2;
    this.boss = new PgBoss({ connectionString, schema: options.queueSchema ?? 'knowledge_jobs', useListenNotify: true });
    this.boss.on('error', (error) => options.onError?.(error));
  }

  async start(options: { workers?: boolean } = {}): Promise<void> {
    if (this.started) return;
    await this.pipeline.store.migrate();
    await this.boss.start();
    await this.boss.createQueue(CLOUD_QUEUES.deadLetter, { retentionSeconds: 2_592_000, deleteAfterSeconds: 2_592_000 });
    const reliable = { retryLimit: 4, retryDelay: 5, retryBackoff: true, retryDelayMax: 300, deadLetter: CLOUD_QUEUES.deadLetter, notify: true } as const;
    await this.boss.createQueue(CLOUD_QUEUES.collect, { ...reliable, policy: 'stately', expireInSeconds: 900 });
    await this.boss.createQueue(CLOUD_QUEUES.scanSources, { ...reliable, policy: 'exclusive', expireInSeconds: 900 });
    await this.boss.createQueue(CLOUD_QUEUES.refresh, { ...reliable, policy: 'exclusive', expireInSeconds: 1_800 });
    await this.boss.createQueue(CLOUD_QUEUES.digest, { ...reliable, policy: 'stately', expireInSeconds: 900 });
    if (options.workers !== false) await this.registerWorkers();
    this.started = true;
  }

  private async runRecorded<T>(key: string, task: () => Promise<T>): Promise<T> {
    const started = Date.now();
    try {
      const result = await task();
      await this.pipeline.store.recordJob(key, 'success', null, this.workerId, Date.now() - started);
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 500) : 'Unknown worker error';
      await this.pipeline.store.recordJob(key, 'failed', message, this.workerId, Date.now() - started).catch(() => undefined);
      throw error;
    }
  }

  private async registerWorkers(): Promise<void> {
    const options = { localConcurrency: this.localConcurrency, batchSize: 1, pollingIntervalSeconds: 2 };
    await this.boss.work<CollectJob>(CLOUD_QUEUES.collect, options, async ([job]) => this.runRecorded(`${CLOUD_QUEUES.collect}:${job.data.sourceId}`, async () => {
      const result = await this.pipeline.syncSource(job.data.sourceId);
      if (result.stored > 0) await this.enqueueRefresh(result.userId);
      return result;
    }));
    await this.boss.work<ScanSourcesJob>(CLOUD_QUEUES.scanSources, options, async ([job]) => {
      const userId = job.data.userId ?? 'default';
      return this.runRecorded(`${CLOUD_QUEUES.scanSources}:${userId}`, async () => {
        const sources = await this.pipeline.store.listSources(userId, true);
        const ids = await Promise.all(sources.map((source) => this.enqueueCollect(source.id)));
        return { discovered: sources.length, enqueued: ids.filter(Boolean).length };
      });
    });
    await this.boss.work<RefreshJob>(CLOUD_QUEUES.refresh, options, async ([job]) => this.runRecorded(`${CLOUD_QUEUES.refresh}:${job.data.userId ?? 'default'}`, () => this.pipeline.refresh(job.data.userId ?? 'default')));
    await this.boss.work<DigestJob>(CLOUD_QUEUES.digest, options, async ([job]) => {
      const userId = job.data.userId ?? 'default';
      const date = job.data.date ?? new Date().toISOString().slice(0, 10);
      return this.runRecorded(`${CLOUD_QUEUES.digest}:${userId}:${date}`, () => this.pipeline.generateDigest(userId, job.data.query ?? 'AI 最新进展', date));
    });
  }

  async enqueueCollect(sourceId: string): Promise<string | null> {
    return this.boss.send(CLOUD_QUEUES.collect, { sourceId }, { singletonKey: sourceId });
  }

  async enqueueRefresh(userId = 'default'): Promise<string | null> {
    return this.boss.send(CLOUD_QUEUES.refresh, { userId }, { singletonKey: userId });
  }

  async enqueueSourceScan(userId = 'default'): Promise<string | null> {
    return this.boss.send(CLOUD_QUEUES.scanSources, { userId }, { singletonKey: userId });
  }

  async enqueueDigest(userId = 'default', query = 'AI 最新进展', date = new Date().toISOString().slice(0, 10)): Promise<string | null> {
    return this.boss.send(CLOUD_QUEUES.digest, { userId, query, date }, { singletonKey: `${userId}:${date}` });
  }

  async scheduleRefresh(cron = '*/15 * * * *', timezone = 'Asia/Shanghai'): Promise<void> {
    await this.boss.schedule(CLOUD_QUEUES.refresh, cron, { userId: 'default' }, { tz: timezone, key: 'global-refresh', singletonKey: 'default' });
  }

  async scheduleSourceScan(cron = '0 * * * *', timezone = 'Asia/Shanghai'): Promise<void> {
    await this.boss.schedule(CLOUD_QUEUES.scanSources, cron, { userId: 'default' }, { tz: timezone, key: 'default-source-scan', singletonKey: 'default' });
  }

  async scheduleDigest(cron = '0 9 * * *', timezone = 'Asia/Shanghai'): Promise<void> {
    await this.boss.schedule(CLOUD_QUEUES.digest, cron, { userId: 'default' }, { tz: timezone, key: 'default-digest' });
  }

  async stats(): Promise<Record<string, QueueStats[]>> {
    const entries = await Promise.all(Object.values(CLOUD_QUEUES).map(async (name) => [name, await this.boss.getQueueStats(name, { force: true })] as const));
    return Object.fromEntries(entries);
  }

  async redriveDeadLetters(limit = 100): Promise<number> {
    return this.boss.redrive(CLOUD_QUEUES.deadLetter, { limit });
  }

  async stop(): Promise<void> {
    if (!this.started) return;
    await this.boss.stop({ graceful: true, timeout: 30_000 });
    this.started = false;
  }
}
