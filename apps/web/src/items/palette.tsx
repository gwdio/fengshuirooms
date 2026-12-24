import {
  catalog,
  itemFromCatalog,
  type CatalogItem,
  type PlacedItem,
  type Point,
} from '@space-planner/core'
import type { PaletteEntry } from '../editor/features.ts'
import { toWorld } from '../editor/viewport.ts'
import { CatalogIcon, ItemGhost } from './PaletteVisuals.tsx'
import { addItem } from './items.ts'

// The furniture catalog as elements panel entries, grouped by category. Tool ids are
// `item:<catalogId>`.

/** The item a catalog entry would place with its centre at `stage` (px). */
export function catalogItemAt(entry: CatalogItem, stage: Point): PlacedItem {
  return itemFromCatalog(catalog, entry, toWorld(stage))
}

export function itemTool(catalogId: string): string {
  return `item:${catalogId}`
}

export const ITEM_PALETTE: readonly PaletteEntry[] = catalog.items.map((entry) => ({
  id: itemTool(entry.id),
  label: entry.name,
  description: 'Click, then click to place, or drag in',
  hint: `Click to place a ${entry.name.toLowerCase()} · Esc exits`,
  tool: itemTool(entry.id),
  group: catalog.categories.find((c) => c.id === entry.categoryId)?.name,
  Icon: () => <CatalogIcon entry={entry} />,
  ghost: (stage) => <ItemGhost item={catalogItemAt(entry, stage)} />,
  drop: (stage) => addItem(catalogItemAt(entry, stage)),
}))

/** The catalog entry behind an `item:` tool. */
export function catalogEntryFor(tool: string): CatalogItem | undefined {
  return catalog.items.find((e) => itemTool(e.id) === tool)
}
