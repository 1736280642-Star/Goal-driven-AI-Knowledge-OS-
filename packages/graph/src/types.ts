import type { L1Fact, EntityNode, EntityEdge } from '@ai-knowledge-os/core';

export type NodeType = EntityNode['type'];
export type EdgeType = EntityEdge['type'];

export interface ExtractedEntity {
  name: string;
  type: NodeType;
  aliases: string[];
  source_ids: string[];
  confidence: number;
}

export interface ExtractedEdge {
  from: string;
  to: string;
  type: EdgeType;
  source_ids: string[];
  confidence: number;
}

export interface GraphBuildResult {
  entities: ExtractedEntity[];
  edges: ExtractedEdge[];
}

export interface GraphBuilder {
  readonly name: string;
  build(facts: L1Fact[]): GraphBuildResult;
}

export interface GraphRunSummary {
  entitiesUpserted: number;
  edgesUpserted: number;
  merged: number;
}

export interface Neighbor {
  node: EntityNode;
  edge: EntityEdge;
}
