import {
  clampScale,
  createPlanMeta,
  META_ID,
  metaCollection,
  wallCollection,
  type History,
  type PlanMeta,
  type Viewport,
} from '@space-planner/core'
import { restoreHistory, takeHistory } from './doc/history.ts'
import { initPanTool } from './editor/panTool.ts'
import { showPlan, useViewport } from './editor/viewport.ts'
import { registerCollection } from './doc/collections.ts'
import { initPersistence } from './persistence/engine.ts'
import { bindPlans } from './persistence/plans.ts'
import { registerLocalSetting } from './persistence/localSettings.ts'
import { registerSessionState } from './persistence/sessionState.ts'
import { isElementTool, useEditorStore, type ElementTool } from './state/editorStore.ts'

// App startup: features plug their data into the shared systems here, then persistence starts.
// To persist a new feature's data, register its collection (document data, later synced), a
// local setting (per-browser preference), or session state (per plan, restored on switching back).

registerCollection(metaCollection)
registerCollection(wallCollection)

registerLocalSetting<boolean>({
  key: 'snapToGrid',
  parse: (raw) => (typeof raw === 'boolean' ? raw : undefined),
  get: () => useEditorStore.getState().snapToGrid,
  set: (snapToGrid) => useEditorStore.setState({ snapToGrid }),
  subscribe: (onChange) =>
    useEditorStore.subscribe((s, prev) => {
      if (s.snapToGrid !== prev.snapToGrid) onChange()
    }),
})

registerLocalSetting<ElementTool>({
  key: 'lastElement',
  parse: (raw) => (isElementTool(raw) ? raw : undefined),
  get: () => useEditorStore.getState().lastElement,
  set: (lastElement) => useEditorStore.setState({ lastElement }),
  subscribe: (onChange) =>
    useEditorStore.subscribe((s, prev) => {
      if (s.lastElement !== prev.lastElement) onChange()
    }),
})

registerLocalSetting<Viewport>({
  key: 'viewport',
  parse: (raw) => {
    if (typeof raw !== 'object' || raw === null) return undefined
    const { scale, offset } = raw as { scale?: unknown; offset?: { x?: unknown; y?: unknown } }
    const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
    if (!finite(scale) || !finite(offset?.x) || !finite(offset?.y)) return undefined
    return { scale: clampScale(scale), offset: { x: offset.x, y: offset.y } }
  },
  get: () => useViewport.getState(),
  set: (vp) => useViewport.setState(vp),
  subscribe: (onChange) => useViewport.subscribe(onChange),
})

// Session state: what switching back to a plan restores. A first visit is a plain load: empty
// history (the load already reset it) and the plan framed.
registerSessionState<History>({
  key: 'history',
  leave: takeHistory,
  enter: (saved) => saved && restoreHistory(saved),
})

registerSessionState<Viewport>({
  key: 'viewport',
  leave: () => useViewport.getState(),
  enter: (saved) => (saved ? useViewport.setState(saved) : showPlan()),
})

initPanTool()

bindPlans(
  initPersistence({
    docName: (c) =>
      (c[metaCollection.name]?.[META_ID] as PlanMeta | undefined)?.name ?? 'Untitled plan',
    newDoc: (taken) => {
      let name = 'Untitled plan'
      for (let n = 2; taken.includes(name); n++) name = `Untitled plan ${n}`
      return { [metaCollection.name]: { [META_ID]: createPlanMeta(name) } }
    },
  }),
)
