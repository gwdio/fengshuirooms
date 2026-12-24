import type { Tool } from '../state/editorStore.ts'
import { CornerHandles } from './CornerHandles.tsx'
import { WallsLayer } from './WallsLayer.tsx'

/** The walls feature's canvas content: the walls, plus corner handles in Select. */
export function WallLayers({ tool }: { tool: Tool }) {
  return (
    <>
      <WallsLayer />
      {tool === 'select' && <CornerHandles />}
    </>
  )
}
