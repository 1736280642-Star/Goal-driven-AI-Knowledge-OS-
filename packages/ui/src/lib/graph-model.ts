// 图谱数据模型与视觉映射（对齐后端 graph 包：7 类实体 + 6 类关系）

export const NODE_TYPES = ['人物', '产品', '机构', '论文', '概念', '事件', '工具'] as const
export type NodeType = (typeof NODE_TYPES)[number]

export const EDGE_TYPES = ['related_to', 'competes_with', 'built_on', 'cites', 'founded_by', 'discussed_in'] as const
export type EdgeType = (typeof EDGE_TYPES)[number]

export interface GraphNode {
  id: string
  name: string
  type: NodeType
  aliases?: string[]
  confidence?: number
  goal_relevance?: number
}

export interface GraphEdge {
  id: string
  from: string
  to: string
  type: EdgeType
  confidence?: number
}

export interface GraphData {
  nodes: GraphNode[]
  edges: GraphEdge[]
}

export const NODE_TYPE_LABEL: Record<NodeType, string> = {
  人物: '人物',
  产品: '产品',
  机构: '机构',
  论文: '论文',
  概念: '概念',
  事件: '事件',
  工具: '工具',
}

export const EDGE_TYPE_LABEL: Record<EdgeType, string> = {
  related_to: '相关',
  competes_with: '竞争',
  built_on: '基于',
  cites: '引用',
  founded_by: '创立于',
  discussed_in: '讨论于',
}

/**
 * 7 类实体分类色（去饱和、可区分；这是「数据分类色」而非品牌 accent，
 * 品牌 accent 仍锁定单一电光蓝，见 index.css）。
 */
export const NODE_COLORS: Record<NodeType, string> = {
  人物: '#e0695e',
  产品: '#4f7cff',
  机构: '#e0a23a',
  论文: '#8f6fd8',
  概念: '#3aa99a',
  事件: '#d16a9a',
  工具: '#7d8791',
}

/** 6 类关系线型：颜色 + 虚线 + 是否有箭头。 */
export const EDGE_STYLE: Record<EdgeType, { color: string; dash?: string; arrow?: boolean }> = {
  related_to: { color: '#9aa4b0' },
  competes_with: { color: '#d0555a', dash: '6 3' },
  built_on: { color: '#4f7cff', arrow: true },
  cites: { color: '#8f6fd8', dash: '2 3', arrow: true },
  founded_by: { color: '#e0a23a', arrow: true },
  discussed_in: { color: '#3aa99a', dash: '4 4', arrow: true },
}
