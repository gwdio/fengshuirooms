import {
  isFiniteNumber,
  isObject,
  isPoint,
  isString,
  type CollectionSpec,
} from '../doc/collection.ts'
import type { Point } from '../geometry/geometry.ts'
import type { Facing, ItemShape, Layer, PlacedItem } from './entities.ts'
import { newId } from './ids.ts'

// Placed furniture (collection `items`). An item is a rectangle or oval of width × height inches,
// centred on `position` and rotated `rotation` degrees clockwise. All pure: the web app renders and
// edits items through these.

const SHAPES: readonly ItemShape[] = ['rect', 'oval']
const LAYERS: readonly Layer[] = ['floor', 'furniture', 'elevated']
const FACINGS: readonly Facing[] = ['north', 'south', 'east', 'west']

/** Smallest width or depth an item can be resized to, inches. */
export const MIN_ITEM_SIZE = 1
/** Rotation snap step, degrees (Shift for free rotation). */
export const ROTATION_STEP = 15
/** How far Duplicate offsets the copy, inches (down and right). */
export const DUPLICATE_OFFSET = 12

export const itemCollection: CollectionSpec<PlacedItem> = {
  name: 'items',
  version: 1,
  parse(raw) {
    if (!isObject(raw) || !isString(raw.id) || !isPoint(raw.position)) return undefined
    if (!SHAPES.includes(raw.shape as ItemShape) || !LAYERS.includes(raw.layer as Layer)) {
      return undefined
    }
    if (
      !isFiniteNumber(raw.width) ||
      !isFiniteNumber(raw.height) ||
      !isFiniteNumber(raw.rotation)
    ) {
      return undefined
    }
    if (raw.width < MIN_ITEM_SIZE || raw.height < MIN_ITEM_SIZE) return undefined
    if (typeof raw.tall !== 'boolean') return undefined
    const optionalString = (v: unknown) => v === undefined || isString(v)
    if (
      !optionalString(raw.catalogId) ||
      !optionalString(raw.color) ||
      !optionalString(raw.label)
    ) {
      return undefined
    }
    if (raw.frontFace !== undefined && !FACINGS.includes(raw.frontFace as Facing)) return undefined
    return {
      id: raw.id,
      ...(raw.catalogId !== undefined && { catalogId: raw.catalogId as string }),
      shape: raw.shape as ItemShape,
      position: { x: raw.position.x, y: raw.position.y },
      width: raw.width,
      height: raw.height,
      rotation: normalizeRotation(raw.rotation),
      layer: raw.layer as Layer,
      tall: raw.tall,
      ...(raw.color !== undefined && { color: raw.color as string }),
      ...(raw.label !== undefined && { label: raw.label as string }),
      ...(raw.frontFace !== undefined && { frontFace: raw.frontFace as Facing }),
    }
  },
}

/**
 * Degrees into [0, 360), rounded to a millionth of a degree: drops float noise from the canvas
 * (a snapped 90° can arrive as 89.99999…), so snapped angles are stored exactly.
 */
export function normalizeRotation(deg: number): number {
  const r = (Math.round(deg * 1e6) / 1e6) % 360
  return r < 0 ? r + 360 : r === 0 ? 0 : r // no -0
}

/** Rounds to the nearest `step` degrees (normalized). */
export function snapRotation(deg: number, step = ROTATION_STEP): number {
  return normalizeRotation(Math.round(deg / step) * step)
}

/** The item's four corners (for an oval, its bounding box's), clockwise from top-left. */
export function itemCorners(item: PlacedItem): Point[] {
  const rad = (item.rotation * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const hw = item.width / 2
  const hh = item.height / 2
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([dx, dy]) => ({
    x: item.position.x + dx! * cos - dy! * sin,
    y: item.position.y + dx! * sin + dy! * cos,
  }))
}

/** Every item's corners: what Fit frames. */
export function itemsBounds(items: readonly PlacedItem[]): Point[] {
  return items.flatMap(itemCorners)
}

/** Moves the given items by `delta`; others keep their identity. */
export function translateItems(
  items: readonly PlacedItem[],
  ids: readonly string[],
  delta: Point,
): PlacedItem[] {
  const moving = new Set(ids)
  return items.map((it) =>
    moving.has(it.id)
      ? { ...it, position: { x: it.position.x + delta.x, y: it.position.y + delta.y } }
      : it,
  )
}

/** Copies of the given items, offset by DUPLICATE_OFFSET, with new ids (in the same order). */
export function duplicateItems(items: readonly PlacedItem[], ids: readonly string[]): PlacedItem[] {
  const wanted = new Set(ids)
  return items
    .filter((it) => wanted.has(it.id))
    .map((it) => ({
      ...it,
      id: newId(),
      position: { x: it.position.x + DUPLICATE_OFFSET, y: it.position.y + DUPLICATE_OFFSET },
    }))
}

/** An item resized and/or rotated in place: sizes clamped to MIN_ITEM_SIZE, rotation normalized. */
export function transformItem(
  item: PlacedItem,
  next: { position: Point; width: number; height: number; rotation: number },
): PlacedItem {
  return {
    ...item,
    position: next.position,
    width: Math.max(MIN_ITEM_SIZE, next.width),
    height: Math.max(MIN_ITEM_SIZE, next.height),
    rotation: normalizeRotation(next.rotation),
  }
}

/** Where an item's label goes: its on-screen angle and the longest it may be before truncating. */
export interface LabelPlacement {
  /** Degrees clockwise on screen, in [-90, 90): never upside down. 0 = horizontal. */
  angle: number
  maxLength: number
}

/**
 * Lays out a label of `text` size (any unit, the same as `size`) on an item drawn `size` big and
 * rotated `rotation`. Horizontal if it fits inside the shape (with `pad` around it); otherwise
 * along the item's longer side, turned to read left-to-right (angle in [-90, 90)).
 * Vertical labels read bottom to top, so every label sits in the same arc. Undefined if
 * the item is too thin for the text at all.
 */
export function labelPlacement(
  item: { shape: PlacedItem['shape']; rotation: number },
  size: { width: number; height: number },
  text: { width: number; height: number },
  pad = 2,
): LabelPlacement | undefined {
  const hw = size.width / 2
  const hh = size.height / 2
  // The text box's corners in the item's own (unrotated) frame, for a horizontal label.
  const rad = (-item.rotation * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const a = text.width / 2 + pad
  const b = text.height / 2
  const inside = ([x, y]: [number, number]) => {
    const lx = x * cos - y * sin
    const ly = x * sin + y * cos
    return item.shape === 'oval'
      ? (lx / hw) ** 2 + (ly / hh) ** 2 <= 1 + 1e-9
      : Math.abs(lx) <= hw + 1e-9 && Math.abs(ly) <= hh + 1e-9
  }
  const corners: [number, number][] = [
    [-a, -b],
    [a, -b],
    [a, b],
    [-a, b],
  ]
  if (corners.every(inside)) return { angle: 0, maxLength: text.width }

  const alongWidth = size.width >= size.height
  const length = alongWidth ? size.width : size.height
  const thickness = alongWidth ? size.height : size.width
  if (thickness < text.height) return undefined
  // An oval's chord at the text's edge is shorter than its axis.
  const usable = item.shape === 'oval' ? length * 0.8 : length
  return {
    angle: readableAngle(item.rotation + (alongWidth ? 0 : 90)),
    maxLength: Math.max(0, usable - 2 * pad),
  }
}

/** A line's direction turned so text along it reads left-to-right: [-90, 90), vertical = -90. */
export function readableAngle(deg: number): number {
  const a = normalizeRotation(deg) // [0, 360)
  if (a < 90) return a
  if (a < 270) return a - 180
  return a - 360
}
