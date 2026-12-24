import type { Point } from '../geometry/geometry.ts'
import type { PlacedItem } from '../model/entities.ts'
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
