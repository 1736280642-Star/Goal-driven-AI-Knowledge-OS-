import { DEFAULT_MIN_CONFIDENCE, DOMAIN_KEYWORDS, evidenceGate } from '@ai-knowledge-os/core';
import type { ChatClient } from './llm-client';
import type { DistillationResult, DistilledFact, DistilledScene, Distiller, DistillerHealth, DistillRecord } from './types';

interface Candidate {
  content?: unknown;
  quote?: unknown;
  confidence?: unknown;
  theme?: unknown;
}

function parseJson(text: string): any {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('LLM distillation response is not JSON');
  return JSON.parse(cleaned.slice(start, end + 1));
}

function normalized(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

function themeOf(content: string, candidate: unknown): string {
  if (typeof candidate === 'string' && candidate.trim()) return candidate.trim().slice(0, 40);
  const lower = content.toLowerCase();
  return DOMAIN_KEYWORDS.find((k) => lower.includes(k.toLowerCase())) ?? '综合';
}

/**
 * 真实 LLM 蒸馏器：模型负责抽取，代码负责证据验证。
 * 每条事实必须带原文逐字 quote，且 quote 确实存在于对应 L0 原文中，否则门控拦截。
 */
export class LlmDistiller implements Distiller {
  readonly name = 'llm';

  constructor(private client: ChatClient) {}

  async healthCheck(): Promise<DistillerHealth> {
    const startedAt = Date.now();
    try {
      const raw = await this.client.complete(
        '你是连接检查器。只输出 JSON，不要补充解释。',
        JSON.stringify({ task: 'health_check', output_schema: { ok: true } }),
      );
      const parsed = parseJson(raw);
      if (parsed?.ok !== true) throw new Error('LLM health response did not confirm ok');
      return {
        ok: true,
        mode: 'llm',
        provider: this.client.name,
        model: this.client.model,
        latencyMs: Date.now() - startedAt,
        message: '模型连接正常',
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      const safeMessage = /HTTP 401|HTTP 403/.test(message)
        ? '模型鉴权失败，请检查运行时凭证'
        : /HTTP 404/.test(message)
          ? '模型接口地址或模型名不可用'
          : /abort|timeout/i.test(message)
            ? '模型连接超时，请检查网络或服务状态'
            : '模型连接失败，请检查运行时配置与服务状态';
      return {
        ok: false,
        mode: 'llm',
        provider: this.client.name,
        model: this.client.model,
        latencyMs: Date.now() - startedAt,
        message: safeMessage,
      };
    }
  }

  async distill(records: DistillRecord[], options: { minConfidence?: number } = {}): Promise<DistillationResult> {
    const minConfidence = options.minConfidence ?? DEFAULT_MIN_CONFIDENCE;
    const facts: DistilledFact[] = [];
    const themes = new Map<string, number[]>();
    let gatedCount = 0;
    const seen = new Set<string>();

    for (const record of records) {
      const raw = await this.client.complete(
        '你是严谨的知识蒸馏器。只能依据给定原文抽取事实，不得补充外部知识。只输出 JSON。',
        JSON.stringify({
          task: '抽取不超过 8 条、每条不超过 200 字的原子事实。quote 必须逐字摘自原文，confidence 为 0 到 1，theme 为简短主题。',
          output_schema: { facts: [{ content: 'string', quote: 'string', confidence: 0.0, theme: 'string' }] },
          source_id: record.id,
          content: record.content.slice(0, 24_000),
        }),
      );
      const parsed = parseJson(raw);
      const candidates: Candidate[] = Array.isArray(parsed?.facts) ? parsed.facts : [];
      const sourceNormalized = normalized(record.content);

      for (const candidate of candidates) {
        const content = typeof candidate.content === 'string' ? candidate.content.trim().slice(0, 200) : '';
        const quote = typeof candidate.quote === 'string' ? candidate.quote.trim() : '';
        const confidence = typeof candidate.confidence === 'number' ? candidate.confidence : Number(candidate.confidence);
        const supported = quote.length >= 4 && sourceNormalized.includes(normalized(quote));
        const gate = evidenceGate(Number.isFinite(confidence) ? confidence : 0, supported ? [record.id] : [], minConfidence);
        const key = `${record.id}\n${content}`;
        if (!content || !gate.allowed || seen.has(key)) {
          gatedCount += 1;
          continue;
        }
        seen.add(key);
        const index = facts.length;
        facts.push({ l0_id: record.id, content, confidence, evidence_quote: quote });
        const theme = themeOf(content, candidate.theme);
        themes.set(theme, [...(themes.get(theme) ?? []), index]);
      }
    }

    const scenes: DistilledScene[] = [...themes.entries()].map(([theme, fact_indices]) => ({
      theme,
      fact_indices,
      summary: fact_indices.map((i) => facts[i].content).join('；').slice(0, 200),
    }));
    return { facts, gatedCount, scenes };
  }
}
