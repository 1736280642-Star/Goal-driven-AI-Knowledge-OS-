const assert = require('node:assert/strict');

async function waitFor(check, timeoutMs = 15_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const value = await check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out after ${timeoutMs}ms`);
}

async function main() {
  const connectionString = process.env.DSH_AI_OS_POSTGRES_URL;
  if (!connectionString) throw new Error('Set DSH_AI_OS_POSTGRES_URL to a disposable PostgreSQL database');
  const suffix = `${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
  const dataSchema = `knowledge_verify_${suffix}`;
  const queueSchema = `jobs_verify_${suffix}`;
  const {
    PostgresDatabase, PostgresKnowledgeStore, CloudKnowledgePipeline, DistributedKnowledgeJobs, CLOUD_QUEUES,
  } = require('../packages/cloud/dist');

  const db1 = new PostgresDatabase(connectionString, { schema: dataSchema });
  const db2 = new PostgresDatabase(connectionString, { schema: dataSchema });
  const pipeline1 = new CloudKnowledgePipeline(new PostgresKnowledgeStore(db1));
  const pipeline2 = new CloudKnowledgePipeline(new PostgresKnowledgeStore(db2));
  let producer;
  let worker1;
  let worker2;
  try {
    await pipeline1.store.migrate();
    await pipeline1.store.migrate();
    await pipeline1.onboard({ identity: 'AI 产品经理', goal: '建立 Agent 与 RAG 知识体系' });
    const collected = await pipeline1.collect([
      { url: 'https://example.com/a', source: 'fixture', raw_content: 'OpenAI Agent 基于 RAG 构建知识检索系统。' },
      { url: 'https://example.com/b', source: 'fixture', raw_content: 'Claude Agent 与 OpenAI Agent 对比需要关注评估与证据。' },
    ]);
    assert.equal(collected.stored, 2);
    assert.equal((await pipeline1.collect([{ url: 'https://example.com/a2', source: 'fixture', raw_content: 'OpenAI Agent 基于 RAG 构建知识检索系统。' }])).skippedDuplicate, 1);
    const refreshed = await pipeline1.refresh();
    assert.ok(refreshed.facts >= 2);
    await pipeline2.generateDigest('default', '知识检索系统');
    const dataStats = await pipeline2.store.stats();
    assert.equal(dataStats.l0_items, 2);
    assert.ok(dataStats.l1_facts >= 2);
    assert.equal(dataStats.daily_digests, 1);

    producer = new DistributedKnowledgeJobs(connectionString, pipeline1, { queueSchema });
    await producer.start({ workers: false });
    const first = await producer.enqueueRefresh('default');
    const duplicate = await producer.enqueueRefresh('default');
    assert.ok(first);
    assert.equal(duplicate, null, 'stately + singletonKey must reject the duplicate queued job');

    worker1 = new DistributedKnowledgeJobs(connectionString, pipeline1, { queueSchema, localConcurrency: 1 });
    worker2 = new DistributedKnowledgeJobs(connectionString, pipeline2, { queueSchema, localConcurrency: 1 });
    await Promise.all([worker1.start(), worker2.start()]);
    await waitFor(async () => {
      const result = await db1.query(`SELECT status FROM "${dataSchema}".job_runs WHERE job_key=$1`, [`${CLOUD_QUEUES.refresh}:default`]);
      return result.rows[0]?.status === 'success' ? result.rows[0] : null;
    });
    const run = await db1.query(`SELECT status, COUNT(*)::int AS count FROM "${dataSchema}".job_runs WHERE job_key=$1 GROUP BY status`, [`${CLOUD_QUEUES.refresh}:default`]);
    assert.deepEqual(run.rows, [{ status: 'success', count: 1 }]);

    const health = await db1.healthCheck();
    assert.equal(health.ok, true);
    console.log(JSON.stringify({ ok: true, migration: 'idempotent', data: dataStats, singletonRejected: true, distributedWorkers: 2, jobRuns: run.rows }));
  } finally {
    await Promise.allSettled([worker1?.stop(), worker2?.stop(), producer?.stop()].filter(Boolean));
    await Promise.allSettled([db1.close(), db2.close()]);
  }
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
