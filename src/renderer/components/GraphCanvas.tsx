import { useEffect, useRef, useState } from 'react'
import { select } from 'd3-selection'
import { zoom, type ZoomTransform } from 'd3-zoom'
import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum
} from 'd3-force'
import type { GraphEdge, KnowledgeNodeView, MasteryState } from '../../shared/learning'

interface GraphNode extends SimulationNodeDatum {
  id: string
  label: string
  status: string
  masteryState: MasteryState
  due: boolean
  dependents: number
}

interface GraphLink extends SimulationLinkDatum<GraphNode> {
  kind: 'prereq' | 'related'
}

function nodeColor(node: GraphNode): string {
  if (node.masteryState === 'proven') return '#059669'
  if (node.masteryState === 'practiced') return '#d97706'
  if (node.masteryState === 'seen') return '#78716c'
  return '#d6d3d1'
}

function nodeRadius(node: GraphNode): number {
  return 7 + Math.min(9, Math.sqrt(node.dependents + 1) * 2.2)
}

export function GraphCanvas({
  nodes,
  edges,
  selectedId,
  onSelect
}: {
  nodes: KnowledgeNodeView[]
  edges: GraphEdge[]
  selectedId: string | null
  onSelect: (id: string) => void
}): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 800, height: 520 })
  const transformRef = useRef<ZoomTransform | null>(null)
  const selectedRef = useRef(selectedId)
  const drawRef = useRef<() => void>(() => undefined)
  const selectRef = useRef(onSelect)

  useEffect(() => {
    selectRef.current = onSelect
  }, [onSelect])

  useEffect(() => {
    selectedRef.current = selectedId
    drawRef.current()
  }, [selectedId])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const update = (): void => {
      const rect = container.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: Math.floor(rect.width), height: Math.floor(rect.height) })
      }
    }

    update()
    const observer = new ResizeObserver(update)
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return

    const dpr = window.devicePixelRatio || 1
    canvas.width = size.width * dpr
    canvas.height = size.height * dpr
    canvas.style.width = `${size.width}px`
    canvas.style.height = `${size.height}px`

    const graphNodes: GraphNode[] = nodes.map((node) => ({
      id: node.id,
      label: node.label,
      status: node.status,
      masteryState: node.masteryState,
      due: node.due,
      dependents: node.dependentCount
    }))
    const graphLinks: GraphLink[] = edges.map((edge) => ({
      source: edge.from,
      target: edge.to,
      kind: edge.kind
    }))

    const draw = (): void => {
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      context.clearRect(0, 0, size.width, size.height)
      context.save()

      const transform = transformRef.current
      if (transform) {
        context.translate(transform.x, transform.y)
        context.scale(transform.k, transform.k)
      }

      context.lineWidth = 1.2
      for (const link of graphLinks) {
        const source = link.source as GraphNode
        const target = link.target as GraphNode
        if (typeof source === 'string' || typeof target === 'string') continue

        context.strokeStyle = link.kind === 'prereq' ? '#d6d3d1' : '#e7e5e4'
        context.setLineDash(link.kind === 'related' ? [4, 4] : [])
        context.beginPath()
        context.moveTo(source.x ?? 0, source.y ?? 0)
        context.lineTo(target.x ?? 0, target.y ?? 0)
        context.stroke()
      }
      context.setLineDash([])

      for (const node of graphNodes) {
        const selected = node.id === selectedRef.current
        const radius = nodeRadius(node)

        context.beginPath()
        context.arc(node.x ?? 0, node.y ?? 0, radius, 0, Math.PI * 2)
        context.fillStyle = nodeColor(node)
        context.fill()
        context.lineWidth = selected ? 3 : 1.5
        context.strokeStyle = node.due ? '#2563eb' : selected ? '#1c1917' : '#faf8f4'
        context.stroke()

        if (selected) {
          context.beginPath()
          context.arc(node.x ?? 0, node.y ?? 0, radius + 4, 0, Math.PI * 2)
          context.strokeStyle = 'rgba(15,118,110,0.4)'
          context.lineWidth = 2
          context.stroke()
        }
      }

      context.font = '11px ui-sans-serif, -apple-system, "Segoe UI", sans-serif'
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      for (const node of graphNodes) {
        const label =
          node.label.length > 26 ? `${node.label.slice(0, 25)}…` : node.label
        const x = node.x ?? 0
        const y = (node.y ?? 0) + nodeRadius(node) + 12
        context.lineWidth = 3
        context.strokeStyle = '#faf8f4'
        context.strokeText(label, x, y)
        context.fillStyle = '#57534e'
        context.fillText(label, x, y)
      }

      context.restore()
    }

    drawRef.current = draw

    const simulation = forceSimulation<GraphNode>(graphNodes)
      .force('charge', forceManyBody().strength(-320))
      .force(
        'link',
        forceLink<GraphNode, GraphLink>(graphLinks)
          .id((node) => node.id)
          .distance(115)
          .strength(0.4)
      )
      .force('center', forceCenter(size.width / 2, size.height / 2))
      .force(
        'collide',
        forceCollide<GraphNode>().radius((node) => nodeRadius(node) + 28)
      )

    simulation.on('tick', draw)
    simulation.stop()
    simulation.tick(140)
    simulation.alpha(0.3).restart()

    const zoomBehavior = zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([0.35, 3])
      .on('zoom', (event) => {
        transformRef.current = event.transform
        draw()
      })

    const selection = select(canvas)
    selection.call(zoomBehavior)
    transformRef.current = null
    draw()

    const handleClick = (event: MouseEvent): void => {
      const rect = canvas.getBoundingClientRect()
      const pointerX = event.clientX - rect.left
      const pointerY = event.clientY - rect.top
      const transform = transformRef.current
      const x = transform ? (pointerX - transform.x) / transform.k : pointerX
      const y = transform ? (pointerY - transform.y) / transform.k : pointerY

      let hit: GraphNode | null = null
      let best = Number.POSITIVE_INFINITY

      for (const node of graphNodes) {
        const dx = (node.x ?? 0) - x
        const dy = (node.y ?? 0) - y
        const distance = dx * dx + dy * dy
        const limit = nodeRadius(node) + 6
        if (distance <= limit * limit && distance < best) {
          best = distance
          hit = node
        }
      }

      if (hit) selectRef.current(hit.id)
    }

    canvas.addEventListener('click', handleClick)

    return () => {
      simulation.stop()
      selection.on('.zoom', null)
      canvas.removeEventListener('click', handleClick)
    }
  }, [nodes, edges, size])

  return (
    <div ref={containerRef} className="relative h-full w-full">
      <canvas ref={canvasRef} data-testid="graph-canvas" className="block h-full w-full" />
      {nodes.length === 0 ? (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-muted">
          No nodes match these filters.
        </div>
      ) : null}
    </div>
  )
}
