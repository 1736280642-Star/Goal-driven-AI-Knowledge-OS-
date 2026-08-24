import { DOMAIN_KEYWORDS } from '@ai-knowledge-os/core';
import type { L1Fact } from '@ai-knowledge-os/core';
import type { SynthesisDraft, Synthesizer, AssetType } from './types';

function themeOf(content: string): string {
  const lower = content.toLowerCase();
  return DOMAIN_KEYWORDS.find((k) => lower.includes(k.toLowerCase())) ?? '综合';
}

function assetTypeFor(theme: string): AssetType {
  if (theme === 'RAG' || theme === 'Agent') return 'sop';
  if (theme === '写作' || theme === '脚本') return 'workflow';
  return 'methodology';
}

/**
 * 规则版资产合成：按主题聚类事实，同主题多来源（≥2）合成一份可执行资产。
 * 真实 LLM 合成（LlmSynthesizer）在 DSH 运行时包装 ctx.llm，接口一致。
 */
export class RuleBasedSynthesizer implements Synthesizer {
  readonly name = 'rule-based';

  synthesize(facts: L1Fact[]): SynthesisDraft[] {
    const groups = new Map<string, L1Fact[]>();
    for (const f of facts) {
      const t = themeOf(f.content);
      const list = groups.get(t) ?? [];
      list.push(f);
      groups.set(t, list);
    }

    const drafts: SynthesisDraft[] = [];
    for (const [theme, list] of groups) {
      if (list.length < 2) continue; // 单来源不合成
      drafts.push({
        type: assetTypeFor(theme),
        title: `${theme} 实践要点`,
        steps: list.map((f) => ({ text: f.content, source_ids: f.source_ids })),
        source_ids: Array.from(new Set(list.flatMap((f) => f.source_ids))),
      });
    }
    return drafts;
  }
}
