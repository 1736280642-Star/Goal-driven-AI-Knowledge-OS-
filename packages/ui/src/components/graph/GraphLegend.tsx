import { NODE_TYPES, EDGE_TYPES, NODE_COLORS, EDGE_STYLE, NODE_TYPE_LABEL, EDGE_TYPE_LABEL } from '@/lib/graph-model'

export function GraphLegend() {
  return (
    <div className="flex flex-col gap-4 text-xs">
      <div>
        <p className="mb-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">实体</p>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
          {NODE_TYPES.map((t) => (
            <div key={t} className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: NODE_COLORS[t] }} />
              <span className="text-muted-foreground">{NODE_TYPE_LABEL[t]}</span>
            </div>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">关系</p>
        <div className="flex flex-col gap-1.5">
          {EDGE_TYPES.map((t) => (
            <div key={t} className="flex items-center gap-2">
              <svg width="20" height="8" className="shrink-0">
                <line x1="0" y1="4" x2="20" y2="4" stroke={EDGE_STYLE[t].color} strokeDasharray={EDGE_STYLE[t].dash} strokeWidth="1.5" />
              </svg>
              <span className="text-muted-foreground">{EDGE_TYPE_LABEL[t]}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
