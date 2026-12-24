import { isElementTool, useEditorStore, type Mode, type Tool } from '../state/editorStore.ts'
import { paletteEntries } from './features.ts'
import { lastElement } from './palette.ts'

// The editor's top-level tools, shown as toolbar buttons with their shortcut. Each one is a mode
// the editor can be in; add new ones (e.g. grouping) here and they get a button and a key.
// A tool may cover several low-level `Tool` states: Place is active for any element tool.

export interface EditorTool {
  id: string
  /** Button text; may depend on state (Place shows what it will place). */
  label: (state: { mode: Mode; lastElement: Tool | undefined }) => string
  /** Shortcut chord, shown on the button. */
  key: string
  /**
   * False when the key needs more than a plain press and another module handles it (Pan: Space
   * is tap-to-toggle / hold-for-temporary, see panTool.ts). Default true.
   */
  bindKey?: boolean
  description: string
  isActive: (tool: Tool) => boolean
  activate: () => void
}

export const EDITOR_TOOLS: readonly EditorTool[] = [
  {
    id: 'select',
    label: () => 'Select',
    key: 'v',
    description: 'Select and move what the current mode edits (room: walls; furniture: furniture)',
    isActive: (tool) => tool === 'select',
    activate: () => useEditorStore.getState().setTool('select'),
  },
  {
    id: 'pan',
    label: () => 'Pan',
    key: 'Space',
    bindKey: false,
    description: 'Drag to move around. Tap Space to toggle; hold Space in any tool to pan briefly',
    isActive: (tool) => tool === 'pan',
    activate: () => useEditorStore.getState().togglePan(),
  },
  {
    id: 'place',
    label: ({ lastElement }) =>
      `Place · ${paletteEntries().find((p) => p.tool === lastElement)?.label ?? '—'}`,
    key: 'p',
    description: 'Place the last used element (pick another in the elements panel, or ↑/↓)',
    isActive: isElementTool,
    activate: () => {
      const { mode, setTool } = useEditorStore.getState()
      const tool = lastElement(mode)
      if (tool) setTool(tool)
    },
  },
]
