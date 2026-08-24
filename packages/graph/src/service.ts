import { Database, NodeRepo, EdgeRepo, GraphLogRepo, newId, nowIso } from '@ai-knowledge-os/core';
import type { L1Fact, EntityNode } from '@ai-knowledge-os/core';
import type { GraphBuilder, GraphRunSummary, Neighbor } from './types';
import { RuleBasedGraphBuilder } from './rule-graph-builder';

/**
 * 图谱服务：构建 → 跨源合并（按名/别名）→ 落库 → append-only 日志；支持点查。
 */
export class GraphService {
  private nodes: NodeRepo;
  private edges: EdgeRepo;
  private log: GraphLogRepo;
  private builder: GraphBuilder;

  constructor(db: Database, builder?: GraphBuilder) {
    this.nodes = new NodeRepo(db);
    this.edges = new EdgeRepo(db);
    this.log = new GraphLogRepo(db);
    this.builder = builder ?? new RuleBasedGraphBuilder();
  }

  run(facts: L1Fact[]): GraphRunSummary {
    const { entities, edges } = this.builder.build(facts);
    let entitiesUpserted = 0;
    let edgesUpserted = 0;
    let merged = 0;

    for (const e of entities) {
      const existing = this.nodes.findByName(e.name);
      if (existing) {
        // 跨源合并：别名 + source_ids 取并集，置信度取高
        const mergedNode = {
          ...existing,
          aliases: Array.from(new Set([...existing.aliases, ...e.aliases])),
          source_ids: Array.from(new Set([...existing.source_ids, ...e.source_ids])),
          confidence: Math.max(existing.confidence, e.confidence),
          updated_at: nowIso(),
        };
        const changed = JSON.stringify(mergedNode.aliases) !== JSON.stringify(existing.aliases)
          || JSON.stringify(mergedNode.source_ids) !== JSON.stringify(existing.source_ids)
          || mergedNode.confidence !== existing.confidence;
        if (!changed) continue;
        this.nodes.insert(mergedNode);
        merged += 1;
      } else {
        this.nodes.insert({
          id: newId(),
          type: e.type,
          name: e.name,
          aliases: e.aliases,
          source_ids: e.source_ids,
          confidence: e.confidence,
          goal_relevance: 0,
          created_at: nowIso(),
          updated_at: nowIso(),
        });
      }
      entitiesUpserted += 1;
      this.log.append('entity', 'upsert', { name: e.name, type: e.type });
    }

    for (const e of edges) {
      const from = this.nodes.findByName(e.from);
      const to = this.nodes.findByName(e.to);
      if (!from || !to) continue;
      const existing = this.edges.find(from.id, to.id, e.type);
      if (existing) {
        const sourceIds = Array.from(new Set([...existing.source_ids, ...e.source_ids]));
        const confidence = Math.max(existing.confidence, e.confidence);
        if (JSON.stringify(sourceIds) === JSON.stringify(existing.source_ids) && confidence === existing.confidence) {
          continue;
        }
        this.edges.insert({
          ...existing,
          source_ids: sourceIds,
          confidence,
        });
      } else {
        this.edges.insert({
          from_id: from.id,
          to_id: to.id,
          type: e.type,
          source_ids: e.source_ids,
          confidence: e.confidence,
          created_at: nowIso(),
        });
      }
      edgesUpserted += 1;
      this.log.append('edge', 'upsert', { from: e.from, to: e.to, type: e.type });
    }

    return { entitiesUpserted, edgesUpserted, merged };
  }

  /** 点查：节点 + 直接邻居（MVP 只做点查，不做路径推理）。 */
  queryNeighbors(nodeId: string): { node: EntityNode; neighbors: Neighbor[] } {
    const node = this.nodes.get(nodeId);
    if (!node) throw new Error(`节点不存在: ${nodeId}`);
    const neighbors: Neighbor[] = [];
    for (const edge of this.edges.listByNode(nodeId)) {
      const otherId = edge.from_id === nodeId ? edge.to_id : edge.from_id;
      const other = this.nodes.get(otherId);
      if (other) neighbors.push({ node: other, edge });
    }
    return { node, neighbors };
  }
}
