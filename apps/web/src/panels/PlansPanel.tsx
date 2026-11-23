import { useDoc } from '../doc/docStore.ts'
import { useMeta } from '../doc/meta.ts'
import { PRIORITY } from '../input/keyboard.ts'
import { useKeyBindings } from '../input/useKeyboard.ts'
import { usePlanIndex } from '../persistence/planIndex.ts'
import { createPlan, deletePlan, openPlan } from '../persistence/plans.ts'
import { useSidebar } from '../state/sidebarStore.ts'

// The plan list, shown in the left sidebar in place of the elements panel (header "Plans" button).
// Click a plan to switch to it. The list stays open until closed (×, Esc, the header button) or
// until you edit the design.

export function PlansPanel() {
  const { name } = useMeta()
  const docId = useDoc((s) => s.docId)
  const stored = usePlanIndex((s) => s.plans)
  const close = () => useSidebar.getState().setView('elements')
  const startRenaming = () => useSidebar.getState().setRenaming(true)

  // The open plan shows its live name (saves are debounced), and is listed even before its first
  // save (a brand-new browser's first plan).
  const plans = stored.some((p) => p.id === docId)
    ? stored.map((p) => (p.id === docId ? { ...p, name } : p))
    : [{ id: docId, name, updatedAt: 0 }, ...stored]

  useKeyBindings([
    { keys: ['Escape'], description: 'Close the plan list', priority: PRIORITY.modal, run: close },
  ])

  const remove = (id: string, planName: string) => {
    if (window.confirm(`Delete "${planName}"? This can't be undone.`)) deletePlan(id)
  }

  return (
    <aside
      className="flex w-56 shrink-0 flex-col border-r border-gray-200 bg-gray-50"
      data-plans-panel
    >
      <div className="flex items-center justify-between border-b border-gray-200 px-3 py-2">
        <span className="text-xs font-semibold tracking-wide text-gray-600 uppercase">
          My plans
        </span>
        <button
          type="button"
          title="Close the plan list (Esc)"
          className="rounded px-1.5 text-gray-500 hover:bg-gray-200 hover:text-gray-900"
          onClick={close}
        >
          ×
        </button>
      </div>
      <div className="border-b border-gray-200 p-2">
        <button
          type="button"
          className="w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-left text-sm hover:bg-gray-100"
          onClick={() => {
            createPlan()
            startRenaming()
          }}
        >
          + New plan
        </button>
      </div>
      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
        {plans.map((p) => {
          const current = p.id === docId
          return (
            <li
              key={p.id}
              data-plan-row={p.name}
              className={`flex items-center rounded border text-sm ${
                current ? 'border-teal-700 bg-teal-50' : 'border-gray-200 bg-white'
              }`}
            >
              <button
                type="button"
                data-plan-open
                aria-current={current}
                title={p.name}
                className={`min-w-0 flex-1 truncate px-2 py-2 text-left ${
                  current ? 'font-semibold text-teal-900' : 'hover:bg-gray-100'
                }`}
                onClick={() => openPlan(p.id)}
              >
                {p.name}
              </button>
              <button
                type="button"
                title={`Rename "${p.name}"`}
                className="px-1.5 py-2 text-gray-500 hover:text-gray-900"
                onClick={() => {
                  openPlan(p.id)
                  startRenaming()
                }}
              >
                ✎
              </button>
              <button
                type="button"
                title={`Delete "${p.name}"`}
                className="px-1.5 py-2 text-gray-500 hover:text-red-700"
                onClick={() => remove(p.id, p.name)}
              >
                🗑
              </button>
            </li>
          )
        })}
      </ul>
    </aside>
  )
}
