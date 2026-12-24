import { create } from 'zustand'

// Drag-out delete: while something being dragged is off the canvas, releasing deletes it. A
// feature's drag arms this; the elements panel shows the "Release to delete" zone while it's armed.

export const useDeleteZone = create<{ armed: boolean }>()(() => ({ armed: false }))

export function setDeleteArmed(armed: boolean): void {
  if (useDeleteZone.getState().armed !== armed) useDeleteZone.setState({ armed })
}
