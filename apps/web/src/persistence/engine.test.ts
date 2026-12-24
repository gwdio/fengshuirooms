import {
  createPlanMeta,
  createWall,
  metaCollection,
  toEntityMap,
  wallCollection,
  writeSnapshot,
} from '@space-planner/core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { commitCollection, getCollection, replaceDoc, useDoc } from '../doc/docStore.ts'
import { useNoticeStore } from '../state/noticeStore.ts'
import { DocStorage, memoryStorage } from './docStorage.ts'
import { initPersistence, type PersistenceHandle } from './engine.ts'
import type { LocalSetting } from './localSettings.ts'
import { usePlanIndex } from './planIndex.ts'
import type { SessionContext, SessionState } from './sessionState.ts'

const specs = [metaCollection, wallCollection]
const W = wallCollection.name
const w1 = createWall({ x: 0, y: 0 }, { x: 96, y: 0 })!
const w2 = createWall({ x: 96, y: 0 }, { x: 96, y: 48 })!

let mem: ReturnType<typeof memoryStorage>
let docs: DocStorage
let handle: PersistenceHandle | undefined

/** A session state that records what it's asked to do, for checking the switch sequence. */
const events: string[] = []
let lastCtx: SessionContext | undefined
const probe: SessionState<string> = {
  key: 'probe',
  leave: () => {
    events.push(`leave ${useDoc.getState().docId}`)
    return `kept by ${useDoc.getState().docId}`
  },
  enter: (saved, ctx) => {
    events.push(
      `enter ${useDoc.getState().docId}: ${typeof saved === 'string' ? saved : 'first visit'}`,
    )
    lastCtx = ctx
  },
}

function start(localSettings: LocalSetting[] = []) {
  handle = initPersistence({
    storage: mem,
    collections: specs,
    localSettings,
    sessionStates: [probe],
    docName: (c) => (c.meta?.plan as { name?: string } | undefined)?.name ?? 'Test plan',
    newDoc: (taken) => ({ meta: toEntityMap([createPlanMeta(`New ${taken.length + 1}`)]) }),
    saveDelayMs: 60_000, // tests flush explicitly
  })
  return handle
}

function seed(id: string, data: unknown) {
  docs.write(
    { id, name: 'seeded', updatedAt: 1 },
    typeof data === 'string' ? data : JSON.stringify(data),
  )
  docs.setActiveId(id)
}

beforeEach(() => {
  events.length = 0
  mem = memoryStorage()
  docs = new DocStorage(mem)
  replaceDoc('fresh', {})
  useNoticeStore.getState().dismiss()
})
afterEach(() => {
  handle?.stop()
  handle = undefined
})

describe('persistence engine', () => {
  it('saves local changes and restores them on the next start', () => {
    const p = start()
    commitCollection(W, [w1, w2])
    p.flush()
    p.stop()
    handle = undefined

    replaceDoc('somethingElse', {})
    start()
    expect(useDoc.getState().docId).toBe('fresh')
    expect(Object.keys(getCollection(W))).toEqual([w1.id, w2.id])
    expect(docs.list()[0]).toMatchObject({ name: 'Test plan' })
  })

  it("doesn't save when nothing changed, or for loads", () => {
    const p = start()
    replaceDoc('x', { [W]: toEntityMap([w1]) })
    p.flush()
    expect(docs.list()).toEqual([])
  })

  it('keeps an unreadable plan untouched and starts fresh with a notice', () => {
    seed('broken', '{not json')
    const p = start()
    expect(useNoticeStore.getState().notice).toMatch(/Couldn't open your last plan/)
    expect(useDoc.getState().docId).not.toBe('broken')
    commitCollection(W, [w1])
    p.flush()
    expect(docs.read('broken')).toBe('{not json')
  })

  it('loads what it can, backs up the original, and reports what was dropped', () => {
    const snap = writeSnapshot({ [W]: toEntityMap([w1]) }, specs)
    snap.collections[W]!.entities.push({ id: 'junk' })
    seed('doc1', snap)
    start()
    expect(Object.keys(getCollection(W))).toEqual([w1.id])
    expect(useNoticeStore.getState().notice).toMatch(/1 damaged walls entry was removed/)
    expect(mem.getItem('space-planner:doc-backup:doc1')).toBe(JSON.stringify(snap))
  })

  it('writes unknown collections back unchanged', () => {
    const snap = writeSnapshot(
      { [W]: toEntityMap([w1]), meta: toEntityMap([createPlanMeta('Mine')]) },
      specs,
    ) as { collections: Record<string, unknown> }
    const furniture = { version: 3, entities: [{ id: 'sofa', anything: true }] }
    snap.collections.furniture = furniture
    seed('doc1', snap)
    const p = start()
    commitCollection(W, [w1, w2])
    p.flush()
    expect(JSON.parse(docs.read('doc1')!).collections.furniture).toEqual(furniture)
  })

  it('restores and saves registered local settings', () => {
    let value = true
    const listeners = new Set<() => void>()
    const setting: LocalSetting<boolean> = {
      key: 'flag',
      parse: (raw) => (typeof raw === 'boolean' ? raw : undefined),
      get: () => value,
      set: (v) => void (value = v),
      subscribe: (cb) => (listeners.add(cb), () => listeners.delete(cb)),
    }
    docs.writeLocal('flag', false)
    start([setting])
    expect(value).toBe(false)
    value = true
    listeners.forEach((l) => l())
    expect(docs.readLocal('flag')).toBe(true)
  })

  it('shows a notice when saving fails, and clears it once saving works again', () => {
    const p = start()
    const realSet = mem.setItem
    mem.setItem = () => {
      throw new Error('QuotaExceededError')
    }
    commitCollection(W, [w1])
    p.flush()
    expect(useNoticeStore.getState().notice).toMatch(/Couldn't save/)
    mem.setItem = realSet
    commitCollection(W, [w1, w2])
    p.flush()
    expect(useNoticeStore.getState().notice).toBeNull()
  })

  describe('plan list', () => {
    it('opens another plan after saving the current one', () => {
      seed('a', writeSnapshot({ [W]: toEntityMap([w1]) }, specs))
      seed('b', writeSnapshot({ [W]: toEntityMap([w2]) }, specs))
      const p = start()
      expect(useDoc.getState().docId).toBe('b')
      commitCollection(W, [w2, w1])
      expect(p.openDoc('a')).toBe(true)
      expect(Object.keys(getCollection(W))).toEqual([w1.id])
      expect(docs.activeId()).toBe('a')
      expect(Object.keys(JSON.parse(docs.read('b')!).collections.walls.entities)).toHaveLength(2)
      expect(usePlanIndex.getState().plans.map((d) => d.id)).toEqual(['b', 'a'])
    })

    it('opening a plan, on startup or switching, saves the old session and enters the new one', () => {
      seed('a', writeSnapshot({}, specs))
      seed('b', writeSnapshot({}, specs))
      const p = start()
      p.openDoc('a')
      p.openDoc('b')
      expect(events).toEqual([
        'enter b: first visit', // startup
        'leave b',
        'enter a: first visit',
        'leave a',
        'enter b: kept by b',
      ])
      expect(mem.getItem('space-planner:session:a')).not.toBeNull()
      events.length = 0
      p.deleteDoc('b') // the deleted plan's session is removed, not saved
      expect(events).toEqual(['enter a: kept by a'])
      expect(mem.getItem('space-planner:session:b')).toBeNull()
    })

    it('session state survives a restart', () => {
      seed('a', writeSnapshot({}, specs))
      start().stop() // saves on stop, like closing the page
      handle = undefined
      events.length = 0
      start()
      expect(events).toEqual(['enter a: kept by a'])
    })

    it("ignores saved session state once the plan's saved data has changed", () => {
      seed('a', writeSnapshot({}, specs))
      start().stop()
      handle = undefined
      seed('a', writeSnapshot({ [W]: toEntityMap([w1]) }, specs)) // e.g. edited in another tab
      events.length = 0
      start()
      expect(events).toEqual(['enter a: first visit'])
    })

    it("doesn't save session state once another tab has saved over the plan", () => {
      seed('a', writeSnapshot({}, specs))
      const p = start()
      seed('a', writeSnapshot({ [W]: toEntityMap([w1]) }, specs)) // another tab's save
      p.stop()
      handle = undefined
      expect(mem.getItem('space-planner:session:a')).toBeNull()
    })

    it("doesn't save session state over unsaved changes", () => {
      const p = start()
      seed(useDoc.getState().docId, writeSnapshot({}, specs))
      mem.setItem = ((orig) =>
        function (this: unknown, k: string, v: string) {
          if (k.startsWith('space-planner:doc:')) throw new Error('full')
          orig.call(mem, k, v)
        })(mem.setItem)
      commitCollection(W, [w1])
      p.stop()
      handle = undefined
      expect(mem.getItem(`space-planner:session:${useDoc.getState().docId}`)).toBeNull()
    })

    it('upgrades entities saved with a session from the collection version they were saved at', () => {
      seed('a', writeSnapshot({}, specs))
      const p = start()
      p.stop()
      handle = undefined
      const record = JSON.parse(mem.getItem('space-planner:session:a')!)
      record.versions.walls = 1
      mem.setItem('space-planner:session:a', JSON.stringify(record))
      start()
      const v1 = { id: 'old', start: { x: 0, y: 0 }, end: { x: 96, y: 0 }, thickness: 4.5 }
      expect(lastCtx!.upgrade(W, v1)).toMatchObject({ id: 'old', kind: 'wall' })
      expect(lastCtx!.upgrade(W, { id: 'junk' })).toBeUndefined()
      expect(lastCtx!.upgrade('furniture', { id: 'x' })).toBeUndefined()
    })

    it('stays on the current plan when the other one is unreadable', () => {
      seed('bad', '{nope')
      seed('good', writeSnapshot({ [W]: toEntityMap([w1]) }, specs))
      const p = start()
      expect(p.openDoc('bad')).toBe(false)
      expect(useDoc.getState().docId).toBe('good')
      expect(events).toEqual(['enter good: first visit']) // startup only; never left
      expect(useNoticeStore.getState().notice).toMatch(/Couldn't open that plan/)
    })

    it('creates a plan that is stored and listed right away', () => {
      const p = start()
      const id = p.createDoc()
      expect(useDoc.getState().docId).toBe(id)
      expect(docs.activeId()).toBe(id)
      expect(usePlanIndex.getState().plans).toMatchObject([{ id, name: 'New 1' }])
    })

    it('deleting the open plan opens the most recent other one, or a new plan', () => {
      seed('a', writeSnapshot({ [W]: toEntityMap([w1]) }, specs))
      seed('b', writeSnapshot({ [W]: toEntityMap([w2]) }, specs))
      docs.backup('b', 'old')
      const p = start()
      commitCollection(W, []) // pending save of the plan about to be deleted
      p.deleteDoc('b')
      expect(useDoc.getState().docId).toBe('a')
      expect(docs.read('b')).toBeNull()
      expect(mem.getItem('space-planner:doc-backup:b')).toBeNull()
      p.flush()
      expect(docs.read('b')).toBeNull() // not written back
      p.deleteDoc('a')
      expect(usePlanIndex.getState().plans).toHaveLength(1)
      expect(useDoc.getState().docId).toBe(usePlanIndex.getState().plans[0]!.id)
    })
  })
})
