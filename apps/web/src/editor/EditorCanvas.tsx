import { visibleGridStep } from '@space-planner/core'
import { useEffect, useRef, useState } from 'react'
import { Layer, Line, Stage } from 'react-konva'
import { useHeldKey } from '../input/useKeyboard.ts'
import { useEditorStore, type Tool } from '../state/editorStore.ts'
import { usePaletteDrag } from './paletteDrag.ts'
import { useSelection } from '../state/selectionStore.ts'
import { clientToStage, isOverCanvas, setCanvasElement } from './canvasElement.ts'
import { features, paletteEntries, type CanvasTool } from './features.ts'
import { useCanvasNavigation } from './useCanvasNavigation.ts'
import { GRID_INCHES, setCanvasSize, toScreen, toWorld, useViewport } from './viewport.ts'
import { ZoomControls } from './ZoomControls.tsx'

export function EditorCanvas() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const tool = useEditorStore((s) => s.tool)
  const mode = useEditorStore((s) => s.mode)
  const setTool = useEditorStore((s) => s.setTool)
  const select = useSelection((s) => s.select)
  const activeTool = useFeatureTools(tool, () => setTool('select'))
  const panning = useCanvasNavigation(containerRef)
  const spaceHeld = useHeldKey(' ')

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    setCanvasElement(el)
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const next = { width: entry.contentRect.width, height: entry.contentRect.height }
      setCanvasSize(next)
      setSize(next)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const { preview, ...toolHandlers } = activeTool ?? {}
  // In Select, clicks on entities stop propagation, so a click reaching the stage is empty space.
  const handlers = activeTool ? toolHandlers : { onClick: () => select([]) }

  const cursor = panning
    ? 'grabbing'
    : spaceHeld || tool === 'pan'
      ? 'grab'
      : tool === 'select'
        ? 'default'
        : 'crosshair'

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-white"
      style={{ cursor }}
    >
      <Stage width={size.width} height={size.height} {...handlers}>
        <Grid width={size.width} height={size.height} />
        {features().map(
          (f) => f.Layers && <f.Layers key={f.id} tool={tool} active={f.mode === mode} />,
        )}
        {preview}
        <PaletteGhost />
      </Stage>
      <ZoomControls />
    </div>
  )
}

/** Grid lines across the visible area, coarsened when zoomed far out. */
function Grid({ width, height }: { width: number; height: number }) {
  const vp = useViewport()
  const step = visibleGridStep(vp, GRID_INCHES)
  const topLeft = toWorld({ x: 0, y: 0 })
  const bottomRight = toWorld({ x: width, y: height })
  const lines = []
  for (let x = Math.floor(topLeft.x / step) * step; x <= bottomRight.x; x += step) {
    const sx = toScreen({ x, y: 0 }).x
    lines.push(<Line key={`v${x}`} points={[sx, 0, sx, height]} stroke="#e5e7eb" />)
  }
  for (let y = Math.floor(topLeft.y / step) * step; y <= bottomRight.y; y += step) {
    const sy = toScreen({ x: 0, y }).y
    lines.push(<Line key={`h${y}`} points={[0, sy, width, sy]} stroke="#e5e7eb" />)
  }
  return <Layer listening={false}>{lines}</Layer>
}

/** Preview of what a drag from the elements panel would drop, while it's over the canvas. */
function PaletteGhost() {
  const drag = usePaletteDrag((s) => s.drag)
  useViewport()
  if (!drag?.dragging || !isOverCanvas(drag.client)) return null
  const stage = clientToStage(drag.client)
  const ghost =
    stage &&
    paletteEntries()
      .find((p) => p.id === drag.entryId)
      ?.ghost(stage)
  if (!ghost) return null
  return <Layer listening={false}>{ghost}</Layer>
}

/**
 * Runs every feature's tool hook (the registry is fixed at boot, so hook order never changes) and
 * returns the one that claims the active tool.
 */
function useFeatureTools(tool: Tool, done: () => void): CanvasTool | undefined {
  let active: CanvasTool | undefined
  for (const feature of features()) {
    const claimed = feature.useTool?.(tool, done)
    active ??= claimed
  }
  return active
}
