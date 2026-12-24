import { MODES, useEditorStore, type Mode } from '../state/editorStore.ts'

// Header switch between room mode (walls, doors, windows) and furniture mode. Keys 1 / 2
// (useEditorShortcuts.ts).

const LABELS: Record<Mode, string> = { room: 'Room', furniture: 'Furniture' }

export function ModeSwitch() {
  const mode = useEditorStore((s) => s.mode)
  const setMode = useEditorStore((s) => s.setMode)
  return (
    <div
      role="radiogroup"
      aria-label="Mode"
      className="flex shrink-0 overflow-hidden rounded border border-gray-300 text-sm"
    >
      {MODES.map((m, i) => (
        <button
          key={m}
          type="button"
          role="radio"
          data-mode={m}
          aria-checked={mode === m}
          title={`${LABELS[m]} mode (${i + 1})`}
          onClick={() => setMode(m)}
          className={`px-2 py-1 whitespace-nowrap ${
            mode === m ? 'bg-gray-800 text-white' : 'hover:bg-gray-100'
          } ${i > 0 ? 'border-l border-gray-300' : ''}`}
        >
          {LABELS[m]} <span className="opacity-60">{i + 1}</span>
        </button>
      ))}
    </div>
  )
}
