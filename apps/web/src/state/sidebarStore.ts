import { create } from 'zustand'

// Which view the left sidebar shows. The plan list takes over the sidebar while it's open.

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
