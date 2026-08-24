import { DOMAIN_KEYWORDS, evidenceGate, DEFAULT_MIN_CONFIDENCE } from '@ai-knowledge-os/core';
import type { DistilledFact, DistilledScene, DistillationResult, Distiller, DistillRecord } from './types';

/**
 * 规则版蒸馏器（Phase 2 默认，确定性，零 LLM 依赖）。
 * L0 原文按句切分为原子事实候选 → 证据门控（source + 置信度）→ 主题聚合为场景。
 * 真实 LLM 蒸馏（LlmDistiller）在 DSH 运行时包装 ctx.llm，接口一致。
 */

function splitSentences(text: string): string[] {
  // 注意：不要用裸 `.` 做分隔符，否则会把 "Claude 3.5" / "v1.2" 这类版本号从小数点处截断
  return text
    .split(/[。！？!?\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function confidenceFor(sentence: string): number {
  if (sentence.length < 8) return 0.5; // 太短，证据不足
  const lower = sentence.toLowerCase();
  const hasDomain = DOMAIN_KEYWORDS.some((k) => lower.includes(k.toLowerCase()));
  if (!hasDomain) return 0.6; // 无领域信号 → 待核实
  return 0.9;
}

function themeOf(sentence: string): string {
  const lower = sentence.toLowerCase();
  return DOMAIN_KEYWORDS.find((k) => lower.includes(k.toLowerCase())) ?? '综合';
}

export class RuleBasedDistiller implements Distiller {
  readonly name = 'rule-based';

  distill(records: DistillRecord[], options: { minConfidence?: number } = {}): DistillationResult {
    const minConfidence = options.minConfidence ?? DEFAULT_MIN_CONFIDENCE;
    const facts: DistilledFact[] = [];
    const scenes: DistilledScene[] = [];
    let gatedCount = 0;

    for (const record of records) {
      const themeMap = new Map<string, number[]>();
      for (const sentence of splitSentences(record.content)) {
        const confidence = confidenceFor(sentence);
        const gate = evidenceGate(confidence, [record.id], minConfidence);
        if (!gate.allowed) {
          gatedCount += 1;
          continue;
        }
        const factIndex = facts.length;
        facts.push({ l0_id: record.id, content: sentence, confidence });
        const theme = themeOf(sentence);
        const idxs = themeMap.get(theme) ?? [];
        idxs.push(factIndex);
        themeMap.set(theme, idxs);
      }
      for (const [theme, idxs] of themeMap) {
        const summary = idxs.map((i) => facts[i].content).join('；').slice(0, 200);
        scenes.push({ theme, summary, fact_indices: idxs });
      }
    }
    return { facts, gatedCount, scenes };
  }
}
