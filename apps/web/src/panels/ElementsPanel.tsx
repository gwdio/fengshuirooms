import { useDeleteZone } from '../editor/deleteZone.ts'
import { paletteEntries, type PaletteEntry } from '../editor/features.ts'
import { lastElement, stepEntry } from '../editor/palette.ts'
import { PRIORITY } from '../input/keyboard.ts'
import { useKeyBindings } from '../input/useKeyboard.ts'
import { isElementTool, useEditorStore, type Mode } from '../state/editorStore.ts'
import { beginPaletteDrag, cancelPaletteDrag, usePaletteDrag } from '../editor/paletteDrag.ts'

// Left side panel: the current mode's palette (room: walls, doors, windows; furniture: the
// catalog, grouped by category). Entries: click to pick the tool, drag onto the canvas to drop one
// in. Dragging something off the canvas deletes it; while that's armed this panel shows a delete
// zone.

const TITLES: Record<Mode, string> = { room: 'Room', furniture: 'Furniture' }
const HELP: Record<Mode, string> = {
  room: 'P: place the last used element · ↑/↓: switch element',
  furniture: 'P: place the last used item · ↑/↓: switch item',
}

export function ElementsPanel() {
  const tool = useEditorStore((s) => s.tool)
  const mode = useEditorStore((s) => s.mode)
  const paletteDrag = usePaletteDrag((s) => s.drag)
  const deleting = useDeleteZone((s) => s.armed)
  const groups = groupEntries(paletteEntries(mode))

  useKeyBindings([
    // For now every Up/Down goes to this panel. When other things want arrows (nudging, lists),
    // route by focus/context here instead of growing this.
    {
      keys: ['ArrowUp'],
      description: 'Previous element',
      allowRepeat: true,
      run: () => stepElement(-1),
    },
    {
      keys: ['ArrowDown'],
      description: 'Next element',
      allowRepeat: true,
      run: () => stepElement(1),
    },
    {
      keys: ['Escape'],
      description: 'Cancel dragging from the panel',
      priority: PRIORITY.modal,
      when: () => usePaletteDrag.getState().drag !== null,
      run: cancelPaletteDrag,
    },
  ])

  return (
    <aside
      data-elements-panel
      className="relative flex w-56 shrink-0 flex-col border-r border-gray-200 bg-gray-50"
    >
      <h2 className="border-b border-gray-200 px-3 py-2 text-xs font-semibold tracking-wide text-gray-600 uppercase">
        {TITLES[mode]}
      </h2>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {groups.map(([group, entries]) => (
          <section key={group ?? ''} className="mb-2">
            {group && <h3 className="px-1 pt-1 pb-1 text-xs font-medium text-gray-500">{group}</h3>}
            <ul className="space-y-1">
              {entries.map((entry) => (
                <PaletteItem key={entry.id} entry={entry} active={tool === entry.tool} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="space-y-1 border-t border-gray-200 px-3 py-2 text-xs text-gray-400">
        <span className="block">{HELP[mode]}</span>
        <span className="block">Drag something off the canvas to delete it.</span>
      </p>

      {deleting && (
        <div
          data-delete-zone
          className="absolute inset-0 flex items-center justify-center border-2 border-dashed border-red-400 bg-red-50/90 text-sm font-medium text-red-700"
        >
          Release to delete
        </div>
      )}
      {paletteDrag?.dragging && (
        <DragChip entryId={paletteDrag.entryId} x={paletteDrag.client.x} y={paletteDrag.client.y} />
      )}
    </aside>
  )
}

function PaletteItem({ entry, active }: { entry: PaletteEntry; active: boolean }) {
  return (
    <li>
      <button
        type="button"
        data-palette={entry.id}
        title={entry.description}
        aria-pressed={active}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.preventDefault() // no text selection or native drag while dragging out
          beginPaletteDrag(entry.id, { x: e.clientX, y: e.clientY })
        }}
        className={`flex w-full cursor-grab touch-none items-center gap-2 rounded border px-2 py-2 text-left text-sm select-none ${
          active
            ? 'border-teal-700 bg-teal-50 text-teal-900'
            : 'border-gray-200 bg-white hover:bg-gray-100'
        }`}
      >
        <entry.Icon />
        <span>
          <span className="block font-medium">{entry.label}</span>
          <span className="block text-xs text-gray-500">{entry.description}</span>
        </span>
      </button>
    </li>
  )
}

function DragChip({ entryId, x, y }: { entryId: string; x: number; y: number }) {
  const entry = paletteEntries().find((p) => p.id === entryId)
  return (
    <div
      className="pointer-events-none fixed z-50 flex items-center gap-1 rounded border border-teal-700 bg-white px-2 py-1 text-xs shadow"
      style={{ left: x + 12, top: y + 12 }}
    >
      {entry && <entry.Icon />} {entry?.label}
    </div>
  )
}

/** Entries by `group`, keeping first-appearance order (ungrouped ones under no heading). */
function groupEntries(entries: readonly PaletteEntry[]): [string | undefined, PaletteEntry[]][] {
  const groups = new Map<string | undefined, PaletteEntry[]>()
  for (const entry of entries) {
    const list = groups.get(entry.group) ?? []
    list.push(entry)
    groups.set(entry.group, list)
  }
  return [...groups]
}

/** Up/Down: from an element tool, move to the previous/next entry; from Select, act like P. */
function stepElement(direction: 1 | -1) {
  const { tool, mode, setTool } = useEditorStore.getState()
  const next = isElementTool(tool) ? stepEntry(tool, direction).tool : lastElement(mode)
  if (next) setTool(next)
}
