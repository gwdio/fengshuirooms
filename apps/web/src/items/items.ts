import {
  duplicateItems as duplicateItemsIn,
  itemCollection,
  MIN_ITEM_SIZE,
  normalizeRotation,
  type ItemShape,
  translateItems as translateItemsIn,
  type PlacedItem,
  type Point,
} from '@space-planner/core'
import { commitCollection, getCollection, useCollectionList } from '../doc/docStore.ts'

// The items feature's view of the document: placed furniture. One commit per user action.

export function useItems(): readonly PlacedItem[] {
  return useCollectionList<PlacedItem>(itemCollection.name)
}

export function getItems(): readonly PlacedItem[] {
  return Object.values(getCollection<PlacedItem>(itemCollection.name))
}

function commitItems(next: readonly PlacedItem[], label: string) {
  commitCollection(itemCollection.name, next, { label })
}

const SHAPE_NAMES: Record<ItemShape, string> = { rect: 'Rectangle', oval: 'Oval' }

/** What an unlabelled item (a custom shape) is called. */
export function shapeName(shape: ItemShape): string {
  return SHAPE_NAMES[shape]
}

/** What an undo step calls these items: the item's label (else its shape), or a count. */
function describe(items: readonly PlacedItem[]): string {
  if (items.length !== 1) return `${items.length} items`
  const item = items[0]!
  return item.label ?? shapeName(item.shape).toLowerCase()
}

export function addItem(item: PlacedItem): string {
  commitItems([...getItems(), item], `Add ${describe([item])}`)
  return item.id
}

export function deleteItems(ids: readonly string[]): void {
  const items = getItems()
  const gone = items.filter((it) => ids.includes(it.id))
  if (gone.length === 0) return
  commitItems(
    items.filter((it) => !ids.includes(it.id)),
    `Delete ${describe(gone)}`,
  )
}

export function translateItems(ids: readonly string[], delta: Point): void {
  if (delta.x === 0 && delta.y === 0) return
  const items = getItems()
  commitItems(
    translateItemsIn(items, ids, delta),
    `Move ${describe(items.filter((it) => ids.includes(it.id)))}`,
  )
}

/** The fields the properties panel and the rotate handle change. */
export type ItemEdit = Partial<
  Pick<PlacedItem, 'width' | 'height' | 'rotation' | 'label' | 'color'>
>

/**
 * Changes one item's fields as one undo step named `verb` ("Resize", …). Sizes are kept at least
 * MIN_ITEM_SIZE, rotation is normalized, and an empty label or an undefined label/color removes it.
 * No-op if nothing changes or the item is gone.
 */
export function editItem(id: string, edit: ItemEdit, verb: string): void {
  const items = getItems()
  const item = items.find((it) => it.id === id)
  if (!item) return
  const next: PlacedItem = { ...item, ...edit }
  if (edit.width !== undefined) next.width = Math.max(MIN_ITEM_SIZE, edit.width)
  if (edit.height !== undefined) next.height = Math.max(MIN_ITEM_SIZE, edit.height)
  if (edit.rotation !== undefined) next.rotation = normalizeRotation(edit.rotation)
  if ('label' in edit) {
    const label = edit.label?.trim()
    if (label) next.label = label
    else delete next.label
  }
  if ('color' in edit && edit.color === undefined) delete next.color
  const keys = new Set([...Object.keys(item), ...Object.keys(next)]) as Set<keyof PlacedItem>
  if ([...keys].every((k) => item[k] === next[k])) return
  commitItems(
    items.map((it) => (it.id === id ? next : it)),
    `${verb} ${describe([item])}`,
  )
}

/** Turns one item about its centre. */
export function rotateItem(id: string, rotation: number): void {
  editItem(id, { rotation }, 'Rotate')
}

/** Returns the copies' ids. */
export function duplicateItems(ids: readonly string[]): string[] {
  const items = getItems()
  const copies = duplicateItemsIn(items, ids)
  if (copies.length === 0) return []
  commitItems([...items, ...copies], `Duplicate ${describe(copies)}`)
  return copies.map((c) => c.id)
}
