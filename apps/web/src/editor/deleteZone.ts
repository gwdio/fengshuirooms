import { create } from 'zustand'
import { isOverCanvas } from './canvasElement.ts'

// Drag-out delete: while something being dragged is off the canvas, releasing deletes it. A
// feature's drag arms this; the elements panel shows the "Release to delete" zone while it's armed.

export const useDeleteZone = create<{ armed: boolean }>()(() => ({ armed: false }))

export function setDeleteArmed(armed: boolean): void {
  if (useDeleteZone.getState().armed !== armed) useDeleteZone.setState({ armed })
}

let stopTracking = () => {}

/**
 * Reports whether the pointer is off the canvas while a canvas drag is in progress; call the
 * returned function (or start another) to stop. Konva stops reporting drag movement once the
 * pointer leaves the stage, so it can't tell us when it comes back.
 */
export function trackPointerOffCanvas(onMove: (outside: boolean) => void): () => void {
  stopTracking()
  const listener = (e: PointerEvent | MouseEvent) =>
    onMove(!isOverCanvas({ x: e.clientX, y: e.clientY }))
  window.addEventListener('mousemove', listener, true)
  window.addEventListener('pointermove', listener, true)
  stopTracking = () => {
    window.removeEventListener('mousemove', listener, true)
    window.removeEventListener('pointermove', listener, true)
    stopTracking = () => {}
  }
  return () => stopTracking()
}
