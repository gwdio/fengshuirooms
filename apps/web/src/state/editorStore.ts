import { create } from 'zustand'
import { useSelection } from './selectionStore.ts'

// Editor UI state. Not part of the document or undo history. snapToGrid and lastElements are
// saved per browser (local settings), the mode per plan (session state); both in boot.ts.

/**
 * What's being edited. Room: walls, doors, windows (furniture faded and locked). Furniture: the
 * furniture (walls drawn but locked). Each feature belongs to one mode (editor/features.ts).
 */
export type Mode = 'room' | 'furniture'
export const MODES: readonly Mode[] = ['room', 'furniture']

/**
 * Tools that place something: the elements panel's entries, defined by features
 * (editor/features.ts), e.g. 'wall' or 'door'.
 */
export type ElementTool = string
export type Tool = 'select' | 'pan' | ElementTool

interface EditorState {
  mode: Mode
  tool: Tool
  /** Global grid snap. Holding Shift inverts it for the current gesture. */
  snapToGrid: boolean
  /**
   * The element most recently picked or dropped in each mode; P ("place") returns to it. Missing:
   * the mode's first entry.
   */
  lastElements: Partial<Record<Mode, ElementTool>>
  /** The tool to return to when Pan is toggled off. */
  toolBeforePan: Tool
  /** Switches mode: back to Select, nothing selected. */
  setMode: (mode: Mode) => void
  setTool: (tool: Tool) => void
  /** Pan on (remembering the current tool), or back to that tool. */
  togglePan: () => void
  /** Records an element as used without switching to it (e.g. dragged in from the panel). */
  noteElementUsed: (element: ElementTool) => void
  toggleSnapToGrid: () => void
}

export const useEditorStore = create<EditorState>()((set) => ({
  mode: 'room',
  tool: 'select',
  snapToGrid: true,
  lastElements: {},
  toolBeforePan: 'select',
  setMode: (mode) => {
    set((s) => (s.mode === mode && s.tool === 'select' ? s : { mode, tool: 'select' }))
    useSelection.getState().select([])
  },
  setTool: (tool) =>
    set((s) =>
      isElementTool(tool)
        ? { tool, lastElements: { ...s.lastElements, [s.mode]: tool } }
        : { tool },
    ),
  togglePan: () =>
    set((s) =>
      s.tool === 'pan' ? { tool: s.toolBeforePan } : { tool: 'pan', toolBeforePan: s.tool },
    ),
  noteElementUsed: (element) =>
    set((s) => ({ lastElements: { ...s.lastElements, [s.mode]: element } })),
  toggleSnapToGrid: () => set((s) => ({ snapToGrid: !s.snapToGrid })),
}))

/** Whether a tool places something (anything but Select and Pan). */
export function isElementTool(tool: Tool): tool is ElementTool {
  return tool !== 'select' && tool !== 'pan'
}

export function isMode(v: unknown): v is Mode {
  return MODES.includes(v as Mode)
}
