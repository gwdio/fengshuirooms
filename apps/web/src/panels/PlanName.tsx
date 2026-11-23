import { useRef, useState } from 'react'
import { setPlanName, useMeta } from '../doc/meta.ts'
import { useSidebar } from '../state/sidebarStore.ts'

// Header: the open plan's name (click to rename) and the button that swaps the left sidebar to
// the plan list. Fixed width, so a long or short name never shifts the controls beside it.

export function PlanName() {
  const { name } = useMeta()
  const view = useSidebar((s) => s.view)
  const setView = useSidebar((s) => s.setView)
  const renaming = useSidebar((s) => s.renaming)
  const setRenaming = useSidebar((s) => s.setRenaming)

  return (
    <div className="flex shrink-0 items-center gap-1" data-plan-header>
      <div className="w-48">
        {renaming ? (
          <NameInput initial={name} onDone={() => setRenaming(false)} />
        ) : (
          <button
            type="button"
            title={`${name} (click to rename)`}
            data-plan-name
            className="block w-full truncate rounded px-1 py-0.5 text-left font-semibold hover:bg-gray-100"
            onClick={() => setRenaming(true)}
          >
            {name}
          </button>
        )}
      </div>
      <button
        type="button"
        title="Your plans"
        aria-expanded={view === 'plans'}
        data-plan-list-toggle
        className={`rounded border px-2 py-1 text-sm ${
          view === 'plans'
            ? 'border-teal-700 bg-teal-50 text-teal-900'
            : 'border-gray-300 hover:bg-gray-100'
        }`}
        onClick={() => setView(view === 'plans' ? 'elements' : 'plans')}
      >
        Plans
      </button>
    </div>
  )
}

/** Inline editor for the open plan's name. Enter or leaving the field saves; Escape cancels. */
export function NameInput({
  initial,
  onDone,
  className = 'w-full',
}: {
  initial: string
  onDone: () => void
  className?: string
}) {
  const [value, setValue] = useState(initial)
  const cancelled = useRef(false)
  return (
    <input
      autoFocus
      aria-label="Plan name"
      data-plan-name-input
      className={`${className} rounded border border-teal-700 px-1 py-0.5 font-semibold outline-none`}
      value={value}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setValue(e.target.value)}
      // Form keys for this field only; the keyboard engine ignores typing in inputs.
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          cancelled.current = true
          e.currentTarget.blur()
        }
      }}
      onBlur={() => {
        if (!cancelled.current) setPlanName(value)
        onDone()
      }}
    />
  )
}
