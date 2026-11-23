import { create } from 'zustand'
import { onChanges } from '../doc/docStore.ts'

// Which view the left sidebar shows. The plan list takes over the sidebar while it's open, and
// any edit to the design (not selecting, not plan housekeeping like renaming) closes it again.

export type SidebarView = 'elements' | 'plans'

interface SidebarState {
  view: SidebarView
  /** Whether the open plan's name is being edited (header field or the plan list's row). */
  renaming: boolean
  setView(view: SidebarView): void
  setRenaming(renaming: boolean): void
}

export const useSidebar = create<SidebarState>()((set) => ({
  view: 'elements',
  renaming: false,
  setView: (view) => set({ view }),
  setRenaming: (renaming) => set({ renaming }),
}))

onChanges(({ origin, undoable }) => {
  const edit = origin === 'local' || origin === 'undo' || origin === 'redo'
  if (edit && undoable !== false) useSidebar.getState().setView('elements')
})
