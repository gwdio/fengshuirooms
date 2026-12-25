import { endpointsOf, wallCollection, type Wall } from '@space-planner/core'
import { getCollection } from '../doc/docStore.ts'
import type { EditorFeature } from '../editor/features.ts'
import { WALL_PALETTE } from './palette.tsx'
import { useOpeningTool } from './useOpeningTool.tsx'
import { useWallPen } from './useWallPen.tsx'
import { WallLayers } from './WallLayers.tsx'
import { WallProperties } from './WallProperties.tsx'
import { deleteSegments, getWalls } from './walls.ts'

// The walls feature (walls, doors, windows) as the editor sees it. Registered in boot.ts.

export const wallsFeature: EditorFeature = {
  id: 'walls',
  mode: 'room',
  palette: WALL_PALETTE,
  Layers: WallLayers,
  useTool(tool, done) {
    // Both hooks run on every render (hook order must not change); only the active one is used.
    const pen = useWallPen(tool === 'wall', done)
    const opening = useOpeningTool(tool === 'door' || tool === 'window' ? tool : null, done)
    if (tool === 'wall') {
      return {
        onMouseDown: pen.onMouseDown,
        onMouseMove: pen.onMouseMove,
        onMouseUp: pen.onMouseUp,
        onMouseLeave: pen.onMouseLeave,
        preview: pen.preview,
      }
    }
    if (tool === 'door' || tool === 'window') {
      return {
        onMouseMove: opening.onMouseMove,
        onMouseLeave: opening.onMouseLeave,
        onClick: opening.onClick,
        preview: opening.preview,
      }
    }
    return undefined
  },
  owns: (id) => id in getCollection<Wall>(wallCollection.name),
  deleteIds: deleteSegments,
  bounds: () => endpointsOf(getWalls()),
  Properties: WallProperties,
}
