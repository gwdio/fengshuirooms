import { redo, undo, useHistory } from '../doc/history.ts'
import { useHeldKey } from '../input/useKeyboard.ts'
import { useEditorStore, type Mode, type Tool } from '../state/editorStore.ts'
import { EDITOR_TOOLS } from './editorTools.ts'
import { paletteEntries } from './features.ts'
import { lastElement as lastElementIn } from './palette.ts'

// Wall, door, and window are picked from the elements panel; the toolbar keeps Select and
// explains whatever tool is active.
const SELECT_HINTS: Record<Mode, string> = {
  room: 'P places the last used element · click to select · drag a wall to move it on its own · drag a door/window to slide it · drag a corner to move every wall there (only the selected ones, if any) · Delete or drag off the canvas removes (doors/windows become wall)',
  furniture:
    'P places the last used item · click to select · drag to move · drag the handles to resize or rotate (15° steps, hold Shift for any angle) · Ctrl/⌘+D duplicates · Delete or drag off the canvas removes',
}
const PAN_HINT =
  'Drag to move around · tap Space or Esc to go back · hold Space in any tool to pan briefly'

/** What the toolbar says about the active tool; element tools describe themselves. */
function hintFor(tool: Tool, mode: Mode): string {
  if (tool === 'select') return SELECT_HINTS[mode]
  if (tool === 'pan') return PAN_HINT
  return paletteEntries().find((e) => e.tool === tool)?.hint ?? ''
}

export function Toolbar() {
  const tool = useEditorStore((s) => s.tool)
  const mode = useEditorStore((s) => s.mode)
  const lastElement = useEditorStore((s) => lastElementIn(s.mode, s.lastElements))
  const snapToGrid = useEditorStore((s) => s.snapToGrid)
  const toggleSnapToGrid = useEditorStore((s) => s.toggleSnapToGrid)
  // What snapping will actually do right now, with Shift's inversion applied.
  const gridActive = snapToGrid !== useHeldKey('Shift')
  const hint = hintFor(tool, mode)

  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className="flex shrink-0 gap-1" role="toolbar" aria-label="Tools">
        {EDITOR_TOOLS.map((t) => {
          const active = t.isActive(tool)
          const label = t.label({ mode, lastElement })
          return (
            <button
              key={t.id}
              type="button"
              data-tool={t.id}
              title={`${label} (${keyName(t.key)}): ${t.description}`}
              aria-pressed={active}
              onClick={t.activate}
              className={`rounded border px-2 py-1 text-sm whitespace-nowrap ${
                active
                  ? 'border-teal-700 bg-teal-700 text-white'
                  : 'border-gray-300 hover:bg-gray-100'
              }`}
            >
              {label} <span className="opacity-60">{keyName(t.key)}</span>
            </button>
          )
        })}
      </div>
      <button
        type="button"
        title="Snap to grid (G to toggle, hold Shift to invert)"
        aria-pressed={snapToGrid}
        onClick={toggleSnapToGrid}
        className={`shrink-0 rounded border px-2 py-1 text-sm ${
          gridActive ? 'border-teal-700 text-teal-800' : 'border-gray-300 text-gray-500'
        }`}
      >
        Grid snap {gridActive ? 'on' : 'off'} <span className="opacity-60">G</span>
      </button>
      <HistoryButtons />
      <p className="truncate text-xs text-gray-500">{hint}</p>
    </div>
  )
}

const MOD =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'

function HistoryButtons() {
  const { canUndo, canRedo, undoLabel, redoLabel } = useHistory()
  const button =
    'rounded border border-gray-300 px-2 py-1 text-sm enabled:hover:bg-gray-100 disabled:opacity-40'
  return (
    <div className="flex shrink-0 gap-1">
      <button
        type="button"
        title={canUndo ? `Undo ${undoLabel ?? ''} (${MOD}Z)` : 'Nothing to undo'}
        disabled={!canUndo}
        onClick={undo}
        className={button}
      >
        Undo
      </button>
      <button
        type="button"
        title={canRedo ? `Redo ${redoLabel ?? ''} (${MOD}Shift+Z)` : 'Nothing to redo'}
        disabled={!canRedo}
        onClick={redo}
        className={button}
      >
        Redo
      </button>
    </div>
  )
}

function keyName(key: string): string {
  return key.length === 1 ? key.toUpperCase() : key
}
