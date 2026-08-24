import { useEffect, useRef, useState } from 'react'
import {
  forceSimulation,
  forceLink,
  forceManyBody,
  forceCenter,
  forceCollide,
  type Simulation,
  type SimulationNodeDatum,
  type SimulationLinkDatum,
} from 'd3-force'
import type { GraphData, GraphNode, GraphEdge } from '@/lib/graph-model'
import { NODE_COLORS, EDGE_STYLE } from '@/lib/graph-model'

const WIDTH = 900
const HEIGHT = 600
const NODE_R = 9

interface SimNode extends SimulationNodeDatum {
  id: string
  name: string
  type: GraphNode['type']
  confidence?: number
}

interface SimLink extends SimulationLinkDatum<SimNode> {
  id: string
  type: GraphEdge['type']
  source: SimNode
  target: SimNode
}

interface Props {
  data: GraphData
  selectedId: string | null
  onSelect: (id: string) => void
}

function trimLine(sx: number, sy: number, tx: number, ty: number) {
  const dx = tx - sx
  const dy = ty - sy
  const len = Math.hypot(dx, dy)
  if (len === 0) return { x1: sx, y1: sy, x2: tx, y2: ty }
  const ux = dx / len
  const uy = dy / len
  return { x1: sx + ux * NODE_R, y1: sy + uy * NODE_R, x2: tx - ux * NODE_R, y2: ty - uy * NODE_R }
}

export function GraphCanvas({ data, selectedId, onSelect }: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const simRef = useRef<Simulation<SimNode, SimLink> | null>(null)
  const nodesRef = useRef<SimNode[]>([])
  const linksRef = useRef<SimLink[]>([])
  const draggingRef = useRef<SimNode | null>(null)
  const panRef = useRef<{ clientX: number; clientY: number; tx: number; ty: number } | null>(null)
  const [, forceRender] = useState(0)
  const [transform, setTransform] = useState({ x: 0, y: 0, k: 1 })

  useEffect(() => {
    const nodeById = new Map<string, SimNode>()
    const simNodes: SimNode[] = data.nodes.map((n) => {
      const sn: SimNode = { id: n.id, name: n.name, type: n.type, confidence: n.confidence }
      nodeById.set(n.id, sn)
      return sn
    })
    const simLinks: SimLink[] = data.edges.map((e) => ({
      id: e.id,
      type: e.type,
      source: nodeById.get(e.from)!,
      target: nodeById.get(e.to)!,
    }))

    const sim = forceSimulation<SimNode>(simNodes)
      .force('link', forceLink<SimNode, SimLink>(simLinks).id((d) => d.id).distance(100).strength(0.4))
      .force('charge', forceManyBody().strength(-300))
      .force('center', forceCenter(WIDTH / 2, HEIGHT / 2))
      .force('collide', forceCollide(30))

    nodesRef.current = simNodes
    linksRef.current = simLinks
    simRef.current = sim

    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      sim.stop()
      sim.tick(400)
      forceRender((n) => n + 1)
    } else {
      sim.on('tick', () => forceRender((n) => n + 1))
      sim.alpha(1).restart()
    }

    return () => {
      sim.stop()
      simRef.current = null
    }
  }, [data])

  function toGraphCoords(clientX: number, clientY: number) {
    const svg = svgRef.current
    if (!svg) return { x: 0, y: 0 }
    const ctm = svg.getScreenCTM()
    if (!ctm) return { x: 0, y: 0 }
    const pt = svg.createSVGPoint()
    pt.x = clientX
    pt.y = clientY
    const p = pt.matrixTransform(ctm.inverse())
    return { x: (p.x - transform.x) / transform.k, y: (p.y - transform.y) / transform.k }
  }

  function onNodePointerDown(e: React.PointerEvent, node: SimNode) {
    e.stopPropagation()
    draggingRef.current = node
    node.fx = node.x
    node.fy = node.y
    simRef.current?.alphaTarget(0.3).restart()
  }

  function onPointerMove(e: React.PointerEvent) {
    if (draggingRef.current) {
      const p = toGraphCoords(e.clientX, e.clientY)
      draggingRef.current.fx = p.x
      draggingRef.current.fy = p.y
      return
    }
    if (panRef.current) {
      setTransform((t) => ({ ...t, x: e.clientX - panRef.current!.clientX + panRef.current!.tx, y: e.clientY - panRef.current!.clientY + panRef.current!.ty }))
    }
  }

  function onPointerUp() {
    if (draggingRef.current) {
      draggingRef.current.fx = null
      draggingRef.current.fy = null
      draggingRef.current = null
      simRef.current?.alphaTarget(0)
    }
    panRef.current = null
  }

  function onBackgroundPointerDown(e: React.PointerEvent) {
    panRef.current = { clientX: e.clientX, clientY: e.clientY, tx: transform.x, ty: transform.y }
  }

  function onWheel(e: React.WheelEvent) {
    e.preventDefault()
    const factor = e.deltaY < 0 ? 1.12 : 0.89
    setTransform((t) => ({ ...t, k: Math.min(3, Math.max(0.3, t.k * factor)) }))
  }

  const neighborIds = new Set<string>()
  if (selectedId) {
    neighborIds.add(selectedId)
    for (const link of linksRef.current) {
      if (link.source.id === selectedId) neighborIds.add(link.target.id)
      else if (link.target.id === selectedId) neighborIds.add(link.source.id)
    }
  }

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="h-full w-full touch-none select-none"
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
      onWheel={onWheel}
    >
      <defs>
        <marker id="graph-arrow" viewBox="0 0 10 10" refX="16" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#9aa4b0" />
        </marker>
      </defs>

      {/* 背景：空白区拖动平移 */}
      <rect width={WIDTH} height={HEIGHT} fill="transparent" onPointerDown={onBackgroundPointerDown} />

      <g transform={`translate(${transform.x},${transform.y}) scale(${transform.k})`}>
        {linksRef.current.map((link) => {
          const { x1, y1, x2, y2 } = trimLine(link.source.x ?? 0, link.source.y ?? 0, link.target.x ?? 0, link.target.y ?? 0)
          const style = EDGE_STYLE[link.type]
          const active = selectedId != null && (link.source.id === selectedId || link.target.id === selectedId)
          return (
            <line
              key={link.id}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={style.color}
              strokeWidth={1.3}
              strokeDasharray={style.dash}
              strokeOpacity={selectedId != null && !active ? 0.12 : 0.65}
              markerEnd={style.arrow ? 'url(#graph-arrow)' : undefined}
            />
          )
        })}

        {nodesRef.current.map((node) => {
          const dimmed = selectedId != null && !neighborIds.has(node.id)
          const isSelected = node.id === selectedId
          return (
            <g
              key={node.id}
              transform={`translate(${node.x ?? 0},${node.y ?? 0})`}
              className="cursor-pointer"
              opacity={dimmed ? 0.22 : 1}
              onPointerDown={(e) => onNodePointerDown(e, node)}
              onClick={() => onSelect(node.id)}
            >
              <circle
                r={isSelected ? 13 : NODE_R}
                fill={NODE_COLORS[node.type]}
                stroke={isSelected ? 'var(--foreground)' : 'none'}
                strokeWidth={isSelected ? 2 : 0}
              />
              <text y={-16} textAnchor="middle" fontSize={11} fill="var(--foreground)">
                {node.name}
              </text>
            </g>
          )
        })}
      </g>
    </svg>
  )
}
