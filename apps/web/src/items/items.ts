import {
  duplicateItems as duplicateItemsIn,
  itemCollection,
  transformItem as transformItemIn,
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

/** What an undo step calls these items: the item's label, or a count. */
function describe(items: readonly PlacedItem[]): string {
  return items.length === 1 ? (items[0]!.label ?? 'item') : `${items.length} items`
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

/** Resizes and/or rotates one item in place. */
export function transformItem(
  id: string,
  next: { position: Point; width: number; height: number; rotation: number },
): void {
  const items = getItems()
  const item = items.find((it) => it.id === id)
  if (!item) return
  const changed = transformItemIn(item, next)
  const label =
    changed.width !== item.width || changed.height !== item.height
      ? `Resize ${describe([item])}`
      : `Rotate ${describe([item])}`
  commitItems(
    items.map((it) => (it.id === id ? changed : it)),
    label,
  )
}

/** Returns the copies' ids. */
export function duplicateItems(ids: readonly string[]): string[] {
  const items = getItems()
  const copies = duplicateItemsIn(items, ids)
  if (copies.length === 0) return []
  commitItems([...items, ...copies], `Duplicate ${describe(copies)}`)
  return copies.map((c) => c.id)
}
