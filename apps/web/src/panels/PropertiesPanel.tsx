import { features } from '../editor/features.ts'
import { useSelection } from '../state/selectionStore.ts'

// Right-hand panel: what's selected, plus the owning feature's section when everything selected
// belongs to one feature.

export function PropertiesPanel() {
  const selectedIds = useSelection((s) => s.selectedIds)
  const owner =
    selectedIds.length > 0
      ? features().find((f) => selectedIds.every((id) => f.owns(id)))
      : undefined
  const Section = owner?.Properties

  return (
    <aside className="w-64 shrink-0 space-y-3 border-l border-gray-200 bg-gray-50 p-3 text-sm text-gray-500">
      <p>{selectedIds.length === 0 ? 'Nothing selected' : `${selectedIds.length} selected`}</p>
      {Section && <Section ids={selectedIds} />}
    </aside>
  )
}
