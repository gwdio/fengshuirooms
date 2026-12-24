import { translateItems, type PlacedItem, type Point } from '@space-planner/core'
import { create } from 'zustand'
import { onChanges } from '../doc/docStore.ts'
import { setDeleteArmed } from '../editor/deleteZone.ts'

// An in-progress move of the selected items. The document only changes on drop (one commit per
// drag); until then the items layer renders `previewItems`.
export interface ItemDrag {
  ids: string[]
  /** Pointer position (stage px) when the drag started. */
  startScreen: Point
  /** Offset so far, inches. */
  delta: Point
  /** Pointer is off the canvas: dropping now deletes (ElementsPanel shows the zone). */
  outside: boolean
}

export const useItemDrag = create<{ drag: ItemDrag | null }>()(() => ({ drag: null }))

export function setItemDrag(drag: ItemDrag | null): void {
  useItemDrag.setState({ drag })
  setDeleteArmed(drag?.outside ?? false)
}

/**
 * The items as they would be if the drag were dropped now. While armed to delete, the dragged
 * items stay where they started (drawn as pending deletion); they must stay mounted, since
 * unmounting the node being dragged ends the drag.
 */
export function previewItems(
  items: readonly PlacedItem[],
  drag: ItemDrag | null,
): readonly PlacedItem[] {
  if (!drag || drag.outside) return items
  return translateItems(items, drag.ids, drag.delta)
}

// Abandon the drag if what's being dragged changes from elsewhere (load, undo, later a peer).
onChanges(({ origin, changes }) => {
  const { drag } = useItemDrag.getState()
  if (!drag || origin === 'local') return
  if (changes.some((c) => drag.ids.includes(c.id))) setItemDrag(null)
})
