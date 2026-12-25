import {
  catalog,
  customItem,
  itemFromCatalog,
  type ItemShape,
  type PlacedItem,
  type Point,
} from '@space-planner/core'
import type { PaletteEntry } from '../editor/features.ts'
import { toWorld } from '../editor/viewport.ts'
import { ItemGhost, ItemIcon } from './PaletteVisuals.tsx'
import { addItem, shapeName } from './items.ts'

// Furniture as elements panel entries: the catalog grouped by category, then custom shapes. Tool
// ids are `item:<catalogId>` and `item:custom-<shape>`.

/** Something the panel can place: a catalog piece or a custom shape. */
interface ItemTemplate {
  tool: string
  label: string
  group: string | undefined
  shape: ItemShape
  width: number
  height: number
  /** A new item centred at `world` (inches). */
  make(world: Point): PlacedItem
}

export function itemTool(catalogId: string): string {
  return `item:${catalogId}`
}

const TEMPLATES: readonly ItemTemplate[] = [
  ...catalog.items.map((entry) => ({
    tool: itemTool(entry.id),
    label: entry.name,
    group: catalog.categories.find((c) => c.id === entry.categoryId)?.name,
    shape: entry.shape,
    width: entry.defaultW,
    height: entry.defaultH,
    make: (world: Point) => itemFromCatalog(catalog, entry, world),
  })),
  ...(['rect', 'oval'] as const).map((shape) => {
    const sample = customItem(shape, { x: 0, y: 0 })
    return {
      tool: itemTool(`custom-${shape}`),
      label: shapeName(shape),
      group: 'Custom',
      shape,
      width: sample.width,
      height: sample.height,
      make: (world: Point) => customItem(shape, world),
    }
  }),
]

/** The template behind an `item:` tool. */
export function templateFor(tool: string): ItemTemplate | undefined {
  return TEMPLATES.find((t) => t.tool === tool)
}

/** The item a template would place with its centre at `stage` (px). */
export function templateItemAt(template: ItemTemplate, stage: Point): PlacedItem {
  return template.make(toWorld(stage))
}

export const ITEM_PALETTE: readonly PaletteEntry[] = TEMPLATES.map((t) => ({
  id: t.tool,
  label: t.label,
  description:
    t.group === 'Custom'
      ? 'Click, then click to place, or drag in; size it in Properties'
      : 'Click, then click to place, or drag in',
  hint: `Click to place a ${t.label.toLowerCase()} · Esc exits`,
  tool: t.tool,
  group: t.group,
  Icon: () => <ItemIcon shape={t.shape} width={t.width} height={t.height} />,
  ghost: (stage) => <ItemGhost item={templateItemAt(t, stage)} />,
  drop: (stage) => addItem(templateItemAt(t, stage)),
}))
