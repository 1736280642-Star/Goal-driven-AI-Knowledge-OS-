import type { L1Fact } from '@ai-knowledge-os/core';
import type { ExtractedEntity, ExtractedEdge, GraphBuildResult, GraphBuilder, NodeType, EdgeType } from './types';
import { ENTITY_GAZETTEER } from './gazetteer';

function entitiesInFact(content: string): Array<{ name: string; type: NodeType; aliases: string[] }> {
  const lower = content.toLowerCase();
  return ENTITY_GAZETTEER
    .filter((e) => lower.includes(e.name.toLowerCase()))
    .map((e) => ({ name: e.name, type: e.type, aliases: e.aliases ?? [] }));
}

function relationTypeFor(content: string): EdgeType {
  if (/竞争|对比|vs|对决/i.test(content)) return 'competes_with';
  if (/基于|依赖|底层|源自|built on/i.test(content)) return 'built_on';
  return 'related_to';
}

/**
 * 规则版图谱构建：词典实体抽取 + 同事实共现关系推理。
 * 6 类关系中的 cites / founded_by / discussed_in 需 LLM 语义判断，留待 LlmGraphBuilder。
 */
export class RuleBasedGraphBuilder implements GraphBuilder {
  readonly name = 'rule-based';

  build(facts: L1Fact[]): GraphBuildResult {
    const entityMap = new Map<string, ExtractedEntity>();
    const edgeMap = new Map<string, ExtractedEdge>();

    for (const fact of facts) {
      const ents = entitiesInFact(fact.content);
      for (const e of ents) {
        const existing = entityMap.get(e.name);
        if (existing) {
          existing.source_ids = Array.from(new Set([...existing.source_ids, ...fact.source_ids]));
          existing.confidence = Math.max(existing.confidence, 0.9);
        } else {
          entityMap.set(e.name, { name: e.name, type: e.type, aliases: e.aliases, source_ids: [...fact.source_ids], confidence: 0.9 });
        }
      }
      const factType = relationTypeFor(fact.content);
      for (let i = 0; i < ents.length; i++) {
        for (let j = i + 1; j < ents.length; j++) {
          const from = ents[i];
          const to = ents[j];
          // competes_with 只在「产品-产品」之间成立，避免把整句共现误标为竞争
          const type: EdgeType = factType === 'competes_with' && !(from.type === '产品' && to.type === '产品')
            ? 'related_to'
            : factType;
          const key = `${from.name}||${to.name}||${type}`;
          const existing = edgeMap.get(key);
          if (existing) {
            existing.source_ids = Array.from(new Set([...existing.source_ids, ...fact.source_ids]));
            existing.confidence = Math.max(existing.confidence, 0.8);
          } else {
            edgeMap.set(key, { from: from.name, to: to.name, type, source_ids: [...fact.source_ids], confidence: 0.8 });
          }
        }
      }
    }

    return { entities: [...entityMap.values()], edges: [...edgeMap.values()] };
  }
}
