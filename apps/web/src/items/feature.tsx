import { itemCollection, itemsBounds, type PlacedItem } from '@space-planner/core'
import { getCollection } from '../doc/docStore.ts'
import type { EditorFeature } from '../editor/features.ts'
import { deleteItems, duplicateItems, getItems } from './items.ts'
import { ItemProperties } from './ItemProperties.tsx'
import { ItemsLayer } from './ItemsLayer.tsx'
import { ITEM_PALETTE } from './palette.tsx'
import { usePlaceItem } from './usePlaceItem.tsx'

// The furniture feature (placed catalog items) as the editor sees it. Registered in boot.ts.

export const itemsFeature: EditorFeature = {
  id: 'items',
  mode: 'furniture',
  palette: ITEM_PALETTE,
  Layers: ItemsLayer,
  useTool: usePlaceItem,
  owns: (id) => id in getCollection<PlacedItem>(itemCollection.name),
  deleteIds: deleteItems,
  duplicateIds: duplicateItems,
  bounds: () => itemsBounds(getItems()),
  Properties: ItemProperties,
}
