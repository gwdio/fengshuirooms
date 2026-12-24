import { EditorCanvas } from './editor/EditorCanvas.tsx'
import { ModeSwitch } from './editor/ModeSwitch.tsx'
import { Toolbar } from './editor/Toolbar.tsx'
import { useEditorShortcuts } from './editor/useEditorShortcuts.ts'
import { useKeyboardRoot } from './input/useKeyboard.ts'
import { ElementsPanel } from './panels/ElementsPanel.tsx'
import { NoticeBar } from './panels/NoticeBar.tsx'
import { PlanName } from './panels/PlanName.tsx'
import { PlansPanel } from './panels/PlansPanel.tsx'
import { useSidebar } from './state/sidebarStore.ts'
import { PropertiesPanel } from './panels/PropertiesPanel.tsx'
import { setUnits, useMeta } from './doc/meta.ts'

export default function App() {
  const { units } = useMeta()
  const sidebar = useSidebar((s) => s.view)
  useKeyboardRoot()
  useEditorShortcuts()

  return (
    <div className="flex h-full flex-col text-gray-900">
      <header className="flex items-center justify-between border-b border-gray-200 px-4 py-2">
        <div className="flex min-w-0 items-center gap-6">
          <div className="flex shrink-0 items-center gap-2">
            <h1 className="shrink-0 text-sm text-gray-500">Space Planner</h1>
            <PlanName />
          </div>
          <ModeSwitch />
          <Toolbar />
        </div>
        <button
          type="button"
          title="Units"
          className="shrink-0 rounded border border-gray-300 px-2 py-1 text-sm hover:bg-gray-100"
          onClick={() => setUnits(units === 'imperial' ? 'metric' : 'imperial')}
        >
          {units === 'imperial' ? 'ft / in' : 'm / cm'}
        </button>
      </header>
      <NoticeBar />
      <main className="flex min-h-0 flex-1">
        {sidebar === 'plans' ? <PlansPanel /> : <ElementsPanel />}
        <div className="min-w-0 flex-1">
          <EditorCanvas />
        </div>
        <PropertiesPanel />
      </main>
    </div>
  )
}
