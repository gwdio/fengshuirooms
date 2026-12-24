import type { Point } from '@space-planner/core'
import { useEditorStore, type ElementTool, type Mode } from '../state/editorStore.ts'
import { useSelection } from '../state/selectionStore.ts'
import { paletteEntries, type PaletteEntry } from './features.ts'

// Generic elements panel behavior. The entries themselves come from features (features.ts).

/** After a drop, select what was created so it can be adjusted straight away. */
export function dropAndSelect(entry: PaletteEntry, stage: Point): void {
  const id = entry.drop(stage)
  if (id) useSelection.getState().select([id])
}

/**
 * The element P places in `mode`: the one last used there, or the mode's first entry. Undefined if
 * the mode has no entries.
 */
export function lastElement(
  mode: Mode,
  lastElements = useEditorStore.getState().lastElements,
): ElementTool | undefined {
  const entries = paletteEntries(mode)
  const last = lastElements[mode]
  return entries.find((e) => e.tool === last)?.tool ?? entries[0]?.tool
}

/** The current mode's entry before/after the one for `tool`, wrapping around (Up/Down). */
export function stepEntry(tool: string, direction: 1 | -1): PaletteEntry {
  const entries = paletteEntries(useEditorStore.getState().mode)
  const i = entries.findIndex((p) => p.tool === tool)
  return entries[(i + direction + entries.length) % entries.length]!
}
