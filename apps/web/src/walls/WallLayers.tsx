import type { Tool } from '../state/editorStore.ts'
import { CornerHandles } from './CornerHandles.tsx'
import { WallsLayer } from './WallsLayer.tsx'

/**
 * The walls feature's canvas content: the walls, plus corner handles in Select. Outside room mode
 * the walls are drawn but locked.
 */
export function WallLayers({ tool, active }: { tool: Tool; active: boolean }) {
  const editable = active && tool === 'select'
  return (
    <>
      <WallsLayer selectable={editable} />
      {editable && <CornerHandles />}
    </>
  )
}
