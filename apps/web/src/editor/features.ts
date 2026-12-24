import type { Point } from '@space-planner/core'
import type Konva from 'konva'
import type { ComponentType, ReactNode } from 'react'
import type { Mode, Tool } from '../state/editorStore.ts'

// Editor features (walls now, furniture next) plug into the editor here instead of the editor
// importing them. A feature registers once, in boot.ts, before the app renders; the editor, the
// panels, and the shortcuts then ask the registry. The editor core never imports a feature.

/** Something the elements panel offers: click to pick its tool, or drag it onto the canvas. */
export interface PaletteEntry {
  id: string
  label: string
  description: string
  /** Toolbar hint while this entry's tool is active. */
  hint: string
  /** Tool selected when the entry is clicked (unique across features). */
  tool: string
  /** Heading the panel lists the entry under (e.g. a furniture category); entries without one come first. */
  group?: string
  Icon: ComponentType
  /** Preview of what dropping at `stage` (px) would create, as Konva nodes; null if nothing. */
  ghost(stage: Point): ReactNode
  /** Drops one in at `stage` (px). Returns the new entity's id. */
  drop(stage: Point): string | undefined
}

type StageHandler = (e: Konva.KonvaEventObject<MouseEvent>) => void

/** A feature's canvas tool while it's active: stage pointer handlers and Konva preview nodes. */
export interface CanvasTool {
  onMouseDown?: StageHandler
  onMouseMove?: StageHandler
  onMouseUp?: StageHandler
  onMouseLeave?: StageHandler
  onClick?: StageHandler
  preview?: ReactNode
}

export interface EditorFeature {
  id: string
  /**
   * The mode the feature is edited in. Outside it, its content is drawn (see Layers' `active`) but
   * can't be selected or changed, and its palette entries aren't offered.
   */
  mode: Mode
  /** Elements panel entries, in order. */
  palette?: readonly PaletteEntry[]
  /**
   * The feature's canvas content (Konva layers), drawn above the grid in registration order.
   * `active`: the editor is in the feature's mode, so its content is interactive.
   */
  Layers?: ComponentType<{ tool: Tool; active: boolean }>
  /**
   * A hook, called on every canvas render: the canvas tool for `tool` if it's one of this
   * feature's tools, else undefined. `done` returns to Select.
   */
  useTool?: (tool: Tool, done: () => void) => CanvasTool | undefined
  /** Whether an entity id belongs to this feature (selection, delete, properties). */
  owns(id: string): boolean
  /** Deletes these ids (all owned by this feature) as one undo step. */
  deleteIds(ids: readonly string[]): void
  /** Copies these ids (all owned by this feature) as one undo step; returns the copies' ids. */
  duplicateIds?(ids: readonly string[]): readonly string[]
  /** Points that frame the feature's content, for Fit and first-visit framing. */
  bounds(): readonly Point[]
  /** Properties panel section for a selection made only of this feature's entities. */
  Properties?: ComponentType<{ ids: readonly string[] }>
}

const registry: EditorFeature[] = []

export function registerFeature(feature: EditorFeature): void {
  if (registry.some((f) => f.id === feature.id)) {
    throw new Error(`Feature "${feature.id}" registered twice`)
  }
  const tools = new Set(paletteEntries().map((e) => e.tool))
  for (const entry of feature.palette ?? []) {
    if (tools.has(entry.tool)) throw new Error(`Palette tool "${entry.tool}" registered twice`)
  }
  registry.push(feature)
}

export function features(): readonly EditorFeature[] {
  return registry
}

/** Elements panel entries, in registration order: every feature's, or only one mode's. */
export function paletteEntries(mode?: Mode): readonly PaletteEntry[] {
  return registry.filter((f) => !mode || f.mode === mode).flatMap((f) => f.palette ?? [])
}

/** Whether `v` names an element tool some feature offers (e.g. validating a saved setting). */
export function isPaletteTool(v: unknown): v is string {
  return paletteEntries().some((e) => e.tool === v)
}

/** Deletes the given ids, each feature removing its own (one undo step per feature). */
export function deleteEntities(ids: readonly string[]): void {
  for (const feature of registry) {
    const owned = ids.filter((id) => feature.owns(id))
    if (owned.length > 0) feature.deleteIds(owned)
  }
}

/** Duplicates the given ids, each feature copying its own; returns every copy's id. */
export function duplicateEntities(ids: readonly string[]): string[] {
  const copies: string[] = []
  for (const feature of registry) {
    const owned = ids.filter((id) => feature.owns(id))
    if (owned.length > 0 && feature.duplicateIds) copies.push(...feature.duplicateIds(owned))
  }
  return copies
}

/** Every registered feature's framing points. */
export function planBounds(): Point[] {
  return registry.flatMap((f) => [...f.bounds()])
}
