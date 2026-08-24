import type { GraphData, GraphNode, GraphEdge, NodeType, EdgeType } from './graph-model'

/**
 * Mock 图谱（演示 7 类实体 + 6 类关系）。
 * 生产环境由 DSH Host 插件 JSON API 提供：`graph.queryNeighbors` + NodeRepo/EdgeRepo。
 */

const n = (id: string, name: string, type: NodeType, extra: Partial<GraphNode> = {}): GraphNode => ({
  id,
  name,
  type,
  confidence: 0.9,
  goal_relevance: 0.6,
  ...extra,
})

const e = (from: string, to: string, type: EdgeType): GraphEdge => ({
  id: `${from}-${to}-${type}`,
  from,
  to,
  type,
  confidence: 0.8,
})

export const MOCK_GRAPH: GraphData = {
  nodes: [
    // 概念
    n('transformer', 'Transformer', '概念'),
    n('llm', '大模型', '概念'),
    n('agent', 'Agent', '概念'),
    n('rag', 'RAG', '概念'),
    n('multimodal', '多模态', '概念'),
    n('agi-safety', 'AGI 安全', '概念'),
    // 产品
    n('gpt4o', 'GPT-4o', '产品', { aliases: ['GPT4o'] }),
    n('claude35', 'Claude 3.5', '产品', { aliases: ['Claude'] }),
    // 机构
    n('openai', 'OpenAI', '机构'),
    n('anthropic', 'Anthropic', '机构'),
    // 人物
    n('sam-altman', 'Sam Altman', '人物'),
    // 论文
    n('attention', 'Attention Is All You Need', '论文'),
    n('bert', 'BERT: Pre-training', '论文'),
    n('rag-paper', 'Retrieval-Augmented Generation', '论文'),
    // 工具
    n('langchain', 'LangChain', '工具'),
    n('chroma', 'Chroma', '工具'),
    // 事件
    n('chatgpt-launch', 'ChatGPT 发布', '事件'),
  ],
  edges: [
    e('agent', 'llm', 'related_to'),
    e('gpt4o', 'claude35', 'competes_with'),
    e('gpt4o', 'transformer', 'built_on'),
    e('gpt4o', 'llm', 'built_on'),
    e('transformer', 'attention', 'built_on'),
    e('bert', 'attention', 'cites'),
    e('openai', 'sam-altman', 'founded_by'),
    e('rag', 'rag-paper', 'discussed_in'),
    e('openai', 'gpt4o', 'related_to'),
    e('anthropic', 'claude35', 'related_to'),
    e('langchain', 'agent', 'related_to'),
    e('chroma', 'rag', 'related_to'),
    e('multimodal', 'llm', 'related_to'),
    e('chatgpt-launch', 'gpt4o', 'related_to'),
  ],
}

/** 点查：返回某节点的直接邻居（生产环境走 graph.queryNeighbors）。 */
export function queryNeighbors(graph: GraphData, nodeId: string): { node: GraphNode; neighbors: Array<{ node: GraphNode; edge: GraphEdge }> } {
  const node = graph.nodes.find((x) => x.id === nodeId)
  if (!node) throw new Error(`节点不存在: ${nodeId}`)
  const neighbors: Array<{ node: GraphNode; edge: GraphEdge }> = []
  for (const edge of graph.edges) {
    if (edge.from !== nodeId && edge.to !== nodeId) continue
    const otherId = edge.from === nodeId ? edge.to : edge.from
    const other = graph.nodes.find((x) => x.id === otherId)
    if (other) neighbors.push({ node: other, edge })
  }
  return { node, neighbors }
}
