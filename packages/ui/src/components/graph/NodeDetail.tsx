import type { GraphNode, GraphEdge } from '@/lib/graph-model'
import { NODE_COLORS, NODE_TYPE_LABEL, EDGE_TYPE_LABEL } from '@/lib/graph-model'

interface Props {
  node: GraphNode
  neighbors: Array<{ node: GraphNode; edge: GraphEdge }>
}

export function NodeDetail({ node, neighbors }: Props) {
  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="flex items-center gap-2">
        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: NODE_COLORS[node.type] }} />
        <span className="text-base font-semibold tracking-tight">{node.name}</span>
      </div>

      <div className="flex flex-col gap-1 font-mono text-xs text-muted-foreground">
        <span>类型：{NODE_TYPE_LABEL[node.type]}</span>
        {node.confidence != null && <span>置信度：{node.confidence.toFixed(2)}</span>}
        {node.goal_relevance != null && <span>目标相关度：{node.goal_relevance.toFixed(2)}</span>}
        {node.aliases && node.aliases.length > 0 && <span>别名：{node.aliases.join(' / ')}</span>}
      </div>

      <div>
        <p className="mb-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">邻居（{neighbors.length}）</p>
        {neighbors.length === 0 ? (
          <p className="text-xs text-muted-foreground">无直接邻居</p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {neighbors.map(({ node: n, edge }) => (
              <div key={edge.id} className="flex items-center justify-between rounded-md border border-border px-2.5 py-1.5">
                <span className="flex items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: NODE_COLORS[n.type] }} />
                  {n.name}
                </span>
                <span className="font-mono text-[11px] text-muted-foreground">{EDGE_TYPE_LABEL[edge.type]}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
