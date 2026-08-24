'use strict';
/**
 * 检索评测：Recall@5 / MRR（合成语料，验证检索 harness；真实 Recall 需真实 embedding + 噪声数据）。
 * 用法：node eval/retrieval.cjs
 */
const path = require('node:path');
const fs = require('node:fs');
const { HybridRetriever } = require('@ai-knowledge-os/injector');

const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'retrieval.json'), 'utf8'));
const facts = data.corpus.map((c) => ({ id: c.id, content: c.content }));
const retriever = new HybridRetriever(facts);

let sumRecall = 0;
let sumMrr = 0;
for (const query of data.queries) {
  const relSet = new Set(query.relevant);
  const topIds = retriever.retrieve(query.q, 5).map((r) => r.fact.id);
  const hits = topIds.filter((id) => relSet.has(id)).length;
  const recall = hits / relSet.size;
  let rr = 0;
  for (let i = 0; i < topIds.length; i++) {
    if (relSet.has(topIds[i])) { rr = 1 / (i + 1); break; }
  }
  sumRecall += recall;
  sumMrr += rr;
  console.log(`  ${query.q} -> Recall@5=${recall.toFixed(2)} MRR=${rr.toFixed(2)}`);
}

const n = data.queries.length;
const recall5 = sumRecall / n;
const mrr = sumMrr / n;
console.log('\n----------------------------------------');
console.log(`Recall@5 = ${recall5.toFixed(3)} | MRR = ${mrr.toFixed(3)}`);
console.log('----------------------------------------');
