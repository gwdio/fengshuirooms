import { useEffect, useRef, useState } from 'react'
import { useDoc } from '../doc/docStore.ts'
import { setPlanName, useMeta } from '../doc/meta.ts'
import { PRIORITY } from '../input/keyboard.ts'
import { useKeyBindings } from '../input/useKeyboard.ts'
import { usePlanIndex } from '../persistence/planIndex.ts'
import { createPlan, deletePlan, openPlan } from '../persistence/plans.ts'

// The open plan's name (click to rename) and a dropdown listing every plan in this browser:
// switch, rename, delete, or start a new one.

export function PlanMenu() {
  const { name } = useMeta()
  const docId = useDoc((s) => s.docId)
  const stored = usePlanIndex((s) => s.plans)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  // The open plan shows its live name (saves are debounced), and is listed even before its first
  // save (a brand-new browser's first plan).
  const plans = stored.some((p) => p.id === docId)
    ? stored.map((p) => (p.id === docId ? { ...p, name } : p))
    : [{ id: docId, name, updatedAt: 0 }, ...stored]

  useKeyBindings([{ keys: ['Escape'], priority: PRIORITY.modal, run: () => setOpen(false) }], open)

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [open])

  const rename = (id: string) => {
    setOpen(false)
    if (id !== docId) openPlan(id)
    setEditing(true)
  }

  const remove = (id: string, planName: string) => {
    if (!window.confirm(`Delete "${planName}"? This can't be undone.`)) return
    setOpen(false)
    deletePlan(id)
  }

  return (
    <div ref={root} className="relative flex min-w-0 shrink items-center" data-plan-menu>
      {editing ? (
        <NameInput initial={name} onDone={() => setEditing(false)} />
      ) : (
        <button
          type="button"
          title="Rename plan"
          data-plan-name
          className="max-w-56 truncate rounded px-1 py-0.5 font-semibold hover:bg-gray-100"
          onClick={() => setEditing(true)}
        >
          {name}
        </button>
      )}
      <button
        type="button"
        title="Your plans"
        aria-expanded={open}
        aria-haspopup="menu"
        data-plan-list-toggle
        className="ml-0.5 rounded px-1 py-0.5 text-gray-500 hover:bg-gray-100"
        onClick={() => setOpen((o) => !o)}
      >
        ▾
      </button>
      {open && (
        <div
          role="menu"
          className="absolute top-full left-0 z-20 mt-1 w-72 rounded border border-gray-200 bg-white py-1 text-sm shadow-lg"
        >
          <div className="px-3 pt-1 pb-1 text-xs font-medium tracking-wide text-gray-500 uppercase">
            My plans
          </div>
          <ul>
            {plans.map((p) => (
              <li key={p.id} data-plan-row={p.name} className="group flex items-center">
                <button
                  type="button"
                  role="menuitem"
                  className={`min-w-0 flex-1 truncate px-3 py-1.5 text-left hover:bg-gray-100 ${
                    p.id === docId ? 'font-semibold text-teal-800' : ''
                  }`}
                  aria-current={p.id === docId}
                  onClick={() => {
                    setOpen(false)
                    openPlan(p.id)
                  }}
                >
                  {p.name}
                </button>
                <button
                  type="button"
                  title={`Rename "${p.name}"`}
                  className="px-2 py-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                  onClick={() => rename(p.id)}
                >
                  Rename
                </button>
                <button
                  type="button"
                  title={`Delete "${p.name}"`}
                  className="px-2 py-1.5 text-gray-500 hover:bg-red-50 hover:text-red-700"
                  onClick={() => remove(p.id, p.name)}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-1 border-t border-gray-200 pt-1">
            <button
              type="button"
              role="menuitem"
              className="w-full px-3 py-1.5 text-left hover:bg-gray-100"
              onClick={() => {
                setOpen(false)
                createPlan()
                setEditing(true)
              }}
            >
              + New plan
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Inline name editor. Enter or leaving the field saves; Escape cancels. */
function NameInput({ initial, onDone }: { initial: string; onDone: () => void }) {
  const [value, setValue] = useState(initial)
  const cancelled = useRef(false)
  return (
    <input
      autoFocus
      aria-label="Plan name"
      data-plan-name-input
      className="w-56 rounded border border-teal-700 px-1 py-0.5 font-semibold outline-none"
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
