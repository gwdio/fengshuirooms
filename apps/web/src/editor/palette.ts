import type { Point } from '@space-planner/core'
import { useSelection } from '../state/selectionStore.ts'
import { paletteEntries, type PaletteEntry } from './features.ts'

// Generic elements panel behavior. The entries themselves come from features (features.ts).

/** After a drop, select what was created so it can be adjusted straight away. */
export function dropAndSelect(entry: PaletteEntry, stage: Point): void {
  const id = entry.drop(stage)
  if (id) useSelection.getState().select([id])
}

/** The entry before/after the one for `tool`, wrapping around (Up/Down in the panel). */
export function stepEntry(tool: string, direction: 1 | -1): PaletteEntry {
  const entries = paletteEntries()
  const i = entries.findIndex((p) => p.tool === tool)
  return entries[(i + direction + entries.length) % entries.length]!
}
