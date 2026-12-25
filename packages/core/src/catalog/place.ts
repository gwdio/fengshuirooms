import type { Point } from '../geometry/geometry.ts'
import type { ItemShape, PlacedItem } from '../model/entities.ts'
import { newId } from '../model/ids.ts'
import type { Catalog, CatalogItem } from './types.ts'

/** A new placed item for a catalog entry, centred at `position`, unrotated, at default size. */
export function itemFromCatalog(catalog: Catalog, entry: CatalogItem, position: Point): PlacedItem {
  const category = catalog.categories.find((c) => c.id === entry.categoryId)
  return {
    id: newId(),
    catalogId: entry.id,
    shape: entry.shape,
    position,
    width: entry.defaultW,
    height: entry.defaultH,
    rotation: 0,
    layer: category?.defaultLayer ?? 'furniture',
    tall: entry.tall,
    label: entry.name,
    ...(entry.frontFace && { frontFace: entry.frontFace }),
  }
}

/** Starting size (inches) of a custom shape; its size is then typed in the properties panel. */
export const CUSTOM_ITEM_SIZE: Record<ItemShape, { width: number; height: number }> = {
  rect: { width: 36, height: 24 },
  oval: { width: 30, height: 30 },
}

/** What a custom shape is called, and the label it starts with. */
export const ITEM_SHAPE_NAMES: Record<ItemShape, string> = { rect: 'Rectangle', oval: 'Oval' }

/** A new custom (non-catalog) rectangle or oval, centred at `position`, labelled with its shape. */
export function customItem(shape: ItemShape, position: Point): PlacedItem {
  return {
    id: newId(),
    shape,
    position,
    ...CUSTOM_ITEM_SIZE[shape],
    rotation: 0,
    layer: 'furniture',
    tall: false,
    label: ITEM_SHAPE_NAMES[shape],
  }
}

/** Whether an item's size may be changed: custom shapes always, catalog pieces if their entry allows. */
export function itemResizable(item: PlacedItem, catalog: Catalog): boolean {
  if (item.catalogId === undefined) return true
  return catalog.items.find((e) => e.id === item.catalogId)?.resizable ?? true
}
