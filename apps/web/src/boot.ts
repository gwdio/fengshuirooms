import {
  clampScale,
  createPlanMeta,
  History,
  itemCollection,
  META_ID,
  metaCollection,
  wallCollection,
  type PlanMeta,
  type SavedHistory,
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
import { registerFeature, isPaletteTool } from './editor/features.ts'
import { getCollection } from './doc/docStore.ts'
import { itemsFeature } from './items/feature.tsx'
import { isMode, MODES, useEditorStore, type Mode } from './state/editorStore.ts'
import { wallsFeature } from './walls/feature.tsx'

// App startup: features plug their data into the shared systems here, then persistence starts.
// To persist a new feature's data, register its collection (document data, later synced), a
// local setting (per-browser preference), or session state (per plan and browser, restored when the
// plan is opened again).

/** Undo steps saved per plan between sessions (the in-memory history keeps more). */
const HISTORY_STEPS_SAVED = 200

registerCollection(metaCollection)
registerCollection(wallCollection)
registerCollection(itemCollection)

// Editor features (what can be drawn and edited); see editor/features.ts. Drawn in this order, so
// furniture sits above walls.
registerFeature(wallsFeature)
registerFeature(itemsFeature)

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

// The last element used per mode. Stored as { room, furniture }; a bare string is the value saved
// before modes existed, when every element was a room one.
registerLocalSetting<Partial<Record<Mode, string>>>({
  key: 'lastElement',
  parse: (raw) => {
    if (isPaletteTool(raw)) return { room: raw }
    if (typeof raw !== 'object' || raw === null) return undefined
    const saved = raw as Record<string, unknown>
    return Object.fromEntries(
      MODES.flatMap((m) => (isPaletteTool(saved[m]) ? [[m, saved[m]]] : [])),
    )
  },
  get: () => useEditorStore.getState().lastElements,
  set: (lastElements) => useEditorStore.setState({ lastElements }),
  subscribe: (onChange) =>
    useEditorStore.subscribe((s, prev) => {
      if (s.lastElements !== prev.lastElements) onChange()
    }),
})

// Session state: saved per plan for this browser, restored when the plan is opened again (on
// startup or switching back). A first visit is a plain load: empty history (the load already reset
// it) and the plan framed.
registerSessionState<SavedHistory>({
  key: 'history',
  leave: () => takeHistory().toJSON(HISTORY_STEPS_SAVED),
  enter: (saved, { upgrade }) => {
    const history = saved === undefined ? undefined : History.fromJSON(saved, upgrade)
    if (history) restoreHistory(history)
  },
})

// Room or furniture mode, per plan. A first visit opens a plan with walls in furniture mode (the
// room is usually done by then) and an empty one in room mode.
registerSessionState<Mode>({
  key: 'mode',
  leave: () => useEditorStore.getState().mode,
  enter: (saved) => {
    const hasWalls = Object.keys(getCollection(wallCollection.name)).length > 0
    useEditorStore.getState().setMode(isMode(saved) ? saved : hasWalls ? 'furniture' : 'room')
  },
})

registerSessionState<Viewport>({
  key: 'viewport',
  leave: () => useViewport.getState(),
  enter: (saved) => {
    const view = parseViewport(saved)
    if (view) useViewport.setState(view)
    else showPlan()
  },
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

function parseViewport(raw: unknown): Viewport | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined
  const { scale, offset } = raw as { scale?: unknown; offset?: { x?: unknown; y?: unknown } }
  const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
  if (!finite(scale) || !finite(offset?.x) || !finite(offset?.y)) return undefined
  return { scale: clampScale(scale), offset: { x: offset.x, y: offset.y } }
}
