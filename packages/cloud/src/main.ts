import { OpenAICompatibleClient, LlmDistiller } from '@ai-knowledge-os/distiller';
import { OpenAICompatibleEmbeddingProvider } from '@ai-knowledge-os/injector';
import { PostgresDatabase } from './database';
import { DistributedKnowledgeJobs } from './jobs';
import { CloudKnowledgePipeline } from './pipeline';
import { PostgresKnowledgeStore } from './store';

async function main(): Promise<void> {
  const connectionString = process.env.DSH_AI_OS_POSTGRES_URL;
  if (!connectionString) throw new Error('DSH_AI_OS_POSTGRES_URL is required');
  const db = new PostgresDatabase(connectionString, { schema: process.env.DSH_AI_OS_POSTGRES_SCHEMA ?? 'knowledge_os' });
  const llm = process.env.DSH_AI_OS_LLM_BASE_URL && process.env.DSH_AI_OS_LLM_MODEL
    ? new LlmDistiller(new OpenAICompatibleClient({
        baseUrl: process.env.DSH_AI_OS_LLM_BASE_URL,
        model: process.env.DSH_AI_OS_LLM_MODEL,
        apiKey: process.env.DSH_AI_OS_LLM_API_KEY,
      }))
    : undefined;
  const embedding = process.env.DSH_AI_OS_EMBEDDING_BASE_URL && process.env.DSH_AI_OS_EMBEDDING_MODEL
    ? new OpenAICompatibleEmbeddingProvider({
        baseUrl: process.env.DSH_AI_OS_EMBEDDING_BASE_URL,
        model: process.env.DSH_AI_OS_EMBEDDING_MODEL,
        apiKey: process.env.DSH_AI_OS_EMBEDDING_API_KEY,
      })
    : undefined;
  const pipeline = new CloudKnowledgePipeline(new PostgresKnowledgeStore(db), { distiller: llm, embeddingProvider: embedding });
  const jobs = new DistributedKnowledgeJobs(connectionString, pipeline, { queueSchema: process.env.DSH_AI_OS_QUEUE_SCHEMA ?? 'knowledge_jobs', onError: (error) => console.error(`[cloud-worker] ${error.message}`) });
  await jobs.start();
  await jobs.scheduleSourceScan(process.env.DSH_AI_OS_SOURCE_CRON ?? '0 * * * *', process.env.DSH_AI_OS_TIMEZONE ?? 'Asia/Shanghai');
  await jobs.scheduleRefresh(process.env.DSH_AI_OS_REFRESH_CRON ?? '*/15 * * * *', process.env.DSH_AI_OS_TIMEZONE ?? 'Asia/Shanghai');
  await jobs.scheduleDigest(process.env.DSH_AI_OS_DIGEST_CRON ?? '0 9 * * *', process.env.DSH_AI_OS_TIMEZONE ?? 'Asia/Shanghai');
  console.log('[cloud-worker] ready (PostgreSQL + distributed jobs)');

  const shutdown = async () => {
    await jobs.stop();
    await db.close();
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error(`[cloud-worker] startup failed: ${error instanceof Error ? error.message : 'unknown error'}`);
  process.exit(1);
});
