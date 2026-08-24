import { Database, AssetRepo, newId, nowIso } from '@ai-knowledge-os/core';
import type { L1Fact } from '@ai-knowledge-os/core';
import type { Synthesizer, SynthesisSummary, SynthesisDraft } from './types';
import { RuleBasedSynthesizer } from './rule-synthesizer';

function toMarkdown(d: SynthesisDraft): string {
  const lines = [`# ${d.title}`, '', '## 步骤'];
  d.steps.forEach((s, i) => {
    lines.push(`${i + 1}. ${s.text}（来源: ${s.source_ids.join(', ')}）`);
  });
  return lines.join('\n');
}

/**
 * 资产合成服务：合成 → 落库，同名主题资产版本递增（来源更新提示「资产有新版本」）。
 */
export class SynthesizerService {
  private assets: AssetRepo;
  private synthesizer: Synthesizer;

  constructor(db: Database, synthesizer?: Synthesizer) {
    this.assets = new AssetRepo(db);
    this.synthesizer = synthesizer ?? new RuleBasedSynthesizer();
  }

  run(facts: L1Fact[], goalId?: string): SynthesisSummary {
    const drafts = this.synthesizer.synthesize(facts);
    let created = 0;
    let updated = 0;
    let unchanged = 0;
    for (const d of drafts) {
      const existing = this.assets.findByTitle(d.title);
      const content = toMarkdown(d);
      if (existing) {
        const sameSources = JSON.stringify([...existing.source_ids].sort()) === JSON.stringify([...d.source_ids].sort());
        if (existing.content === content && sameSources && existing.type === d.type) {
          unchanged += 1;
          continue;
        }
        this.assets.insert({
          id: existing.id,
          type: d.type,
          title: d.title,
          goal_id: existing.goal_id ?? goalId ?? null,
          content,
          source_ids: d.source_ids,
          version: existing.version + 1,
          created_at: existing.created_at,
        });
        updated += 1;
      } else {
        this.assets.insert({
          id: newId(),
          type: d.type,
          title: d.title,
          goal_id: goalId ?? null,
          content,
          source_ids: d.source_ids,
          version: 1,
          created_at: nowIso(),
        });
        created += 1;
      }
    }
    return { created, updated, unchanged };
  }
}
