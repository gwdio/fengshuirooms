import {
  createWall,
  placeOpening as placeOpeningIn,
  type Point,
  type Wall,
} from '@space-planner/core'
import type { ComponentType } from 'react'
import type { PaletteEntry } from '../editor/features.ts'
import { DoorIcon, SegmentGhost, WallIcon, WindowIcon } from './PaletteVisuals.tsx'
import { findOpeningHost, snapScreenPoint } from './snapping.ts'
import { addWall, getWalls, placeOpening } from './walls.ts'

// The walls feature's elements panel entries: Wall, Door, Window.

/** Length of a wall dropped from the panel, inches. */
const DROPPED_WALL_LENGTH = 48

function droppedWall(stage: Point): Wall | undefined {
  const c = snapScreenPoint(stage).point
  const half = DROPPED_WALL_LENGTH / 2
  return createWall({ x: c.x - half, y: c.y }, { x: c.x + half, y: c.y })
}

function openingEntry(kind: 'door' | 'window', label: string, Icon: ComponentType): PaletteEntry {
  const ghostOpening = (stage: Point) => {
    const target = findOpeningHost(stage)
    if (!target) return undefined
    const before = new Set(getWalls().map((w) => w.id))
    return placeOpeningIn(getWalls(), target.hostId, target.center, kind)?.find(
      (w) => w.kind === kind && !before.has(w.id),
    )
  }
  return {
    id: kind,
    label,
    description: `Click, then click a wall, or drag onto a wall`,
    hint: `Click a wall to add a ${kind} · Esc exits`,
    tool: kind,
    Icon,
    ghost(stage) {
      const opening = ghostOpening(stage)
      return opening ? <SegmentGhost wall={opening} /> : null
    },
    drop(stage) {
      const target = findOpeningHost(stage)
      return target && placeOpening(target.hostId, target.center, kind)
    },
  }
}

export const WALL_PALETTE: readonly PaletteEntry[] = [
  {
    id: 'wall',
    label: 'Wall',
    description: 'Click to draw walls, or drag in a 4′ wall',
    hint: 'Click corners or drag a wall · start or end on any wall · click the start to close · double-click / Enter to finish · Backspace undoes last wall · Esc exits',
    tool: 'wall',
    Icon: WallIcon,
    ghost(stage) {
      const wall = droppedWall(stage)
      return wall ? <SegmentGhost wall={wall} /> : null
    },
    drop(stage) {
      const wall = droppedWall(stage)
      return wall && addWall(wall.start, wall.end)
    },
  },
  openingEntry('door', 'Door', DoorIcon),
  openingEntry('window', 'Window', WindowIcon),
]
