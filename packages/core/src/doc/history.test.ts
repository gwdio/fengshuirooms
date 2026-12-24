import { describe, expect, it } from 'vitest'
import {
  applyChanges,
  currentValues,
  type ChangeBatch,
  type DocCollections,
  type Entity,
} from './doc.ts'
import { History, type UpgradeEntity } from './history.ts'

// A tiny harness standing in for the doc store: applies batches and feeds them to History.
function setup() {
  let docs: DocCollections = {}
  let h = new History()
  const apply = (batch: ChangeBatch) => {
    const previous = currentValues(docs, batch.changes)
    docs = applyChanges(docs, batch.changes)
    h.record({ ...batch, previous })
  }
  const put = (id: string, v: number, label = 'edit') =>
    apply({
      origin: 'local',
      label,
      changes: [{ collection: 't', id, value: { id, v } as Entity }],
    })
  const undo = () => {
    const r = h.undoBatch(docs)
    if (r) h.applyReverting(r.reverts, () => apply(r.batch))
    return r
  }
  const redo = () => {
    const r = h.redoBatch(docs)
    if (r) h.applyReverting(r.reverts, () => apply(r.batch))
    return r
  }
  const value = (id: string) => (docs.t?.[id] as (Entity & { v: number }) | undefined)?.v
  /** Replaces every entity with an equal copy, as re-reading the document from storage does. */
  const reread = () => {
    docs = JSON.parse(JSON.stringify(docs)) as DocCollections
  }
  /** Saves the history as text and restores it, as a reload would. */
  const reload = (upgrade: UpgradeEntity = (_, v) => v as Entity, maxSteps?: number) => {
    reread()
    const saved: unknown = JSON.parse(JSON.stringify(h.toJSON(maxSteps)))
    const restored = History.fromJSON(saved, upgrade)
    if (!restored) throw new Error('history did not restore')
    h = restored
  }
  /** Replaces the document's values, as a collection migration would. */
  const migrate = (f: (e: Entity) => Entity) => {
    docs = { t: Object.fromEntries(Object.entries(docs.t ?? {}).map(([k, e]) => [k, f(e)])) }
  }
  return {
    get history() {
      return h
    },
    apply,
    put,
    undo,
    redo,
    value,
    reread,
    reload,
    migrate,
    docs: () => docs,
  }
}

describe('History', () => {
  it('undoes and redoes edits in order', () => {
    const h = setup()
    h.put('a', 1, 'Add a')
    h.put('a', 2, 'Change a')
    h.undo()
    expect(h.value('a')).toBe(1)
    h.undo()
    expect(h.value('a')).toBeUndefined()
    expect(h.history.canUndo()).toBe(false)
    h.redo()
    expect(h.value('a')).toBe(1)
    h.redo()
    expect(h.value('a')).toBe(2)
    expect(h.history.canRedo()).toBe(false)
  })

  it('records undo and redo as forward entries linked to what they revert', () => {
    const h = setup()
    h.put('a', 1, 'Add a')
    h.undo()
    h.redo()
    const log = h.history.log()
    expect(log.map((e) => [e.seq, e.origin, e.label, e.reverts])).toEqual([
      [1, 'local', 'Add a', undefined],
      [2, 'undo', 'Undo Add a', 1],
      [3, 'redo', 'Add a', 2],
    ])
  })

  it('can undo a redo again', () => {
    const h = setup()
    h.put('a', 1)
    h.undo()
    h.redo()
    h.undo()
    expect(h.value('a')).toBeUndefined()
  })

  it('a new edit clears redo', () => {
    const h = setup()
    h.put('a', 1)
    h.undo()
    h.put('b', 1)
    expect(h.history.canRedo()).toBe(false)
  })

  it('never clobbers a change made by someone else after the edit', () => {
    const h = setup()
    h.put('a', 1)
    h.put('b', 1)
    h.apply({
      origin: 'local',
      label: 'Edit both',
      changes: [
        { collection: 't', id: 'a', value: { id: 'a', v: 2 } as Entity },
        { collection: 't', id: 'b', value: { id: 'b', v: 2 } as Entity },
      ],
    })
    h.apply({
      origin: 'remote',
      changes: [{ collection: 't', id: 'a', value: { id: 'a', v: 9 } as Entity }],
    })
    h.undo()
    expect(h.value('a')).toBe(9) // left alone
    expect(h.value('b')).toBe(1) // reverted
  })

  it('skips edits that were entirely overwritten since', () => {
    const h = setup()
    h.put('a', 1)
    h.put('b', 1)
    h.apply({
      origin: 'remote',
      changes: [{ collection: 't', id: 'b', value: { id: 'b', v: 9 } as Entity }],
    })
    h.undo() // b's edit can't be undone, so this undoes a's
    expect(h.value('b')).toBe(9)
    expect(h.value('a')).toBeUndefined()
  })

  it('logs non-undoable batches without touching undo or redo', () => {
    const h = setup()
    h.put('a', 1)
    h.undo()
    h.apply({
      origin: 'local',
      undoable: false,
      changes: [{ collection: 't', id: 'n', value: { id: 'n' } as Entity }],
    })
    expect(h.history.canRedo()).toBe(true)
    expect(h.history.canUndo()).toBe(false)
    expect(h.history.log()).toHaveLength(3)
  })

  it('does not offer remote changes for undo', () => {
    const h = setup()
    h.apply({ origin: 'remote', changes: [{ collection: 't', id: 'r', value: { id: 'r' } }] })
    expect(h.history.canUndo()).toBe(false)
  })

  it('ignores load batches; clearing is up to the caller', () => {
    const h = setup()
    h.put('a', 1)
    h.apply({ origin: 'load', changes: [] })
    expect(h.history.canUndo()).toBe(true)
    h.history.clear()
    expect(h.history.canUndo()).toBe(false)
    expect(h.history.log()).toEqual([])
  })

  it('still undoes and redoes after the document is re-read as equal copies', () => {
    const h = setup()
    h.put('a', 1)
    h.put('a', 2)
    h.reread()
    h.undo()
    expect(h.value('a')).toBe(1)
    h.reread()
    h.redo()
    expect(h.value('a')).toBe(2)
  })

  it('after a re-read, still leaves alone entities that really changed', () => {
    const h = setup()
    h.put('a', 1)
    h.reread()
    h.apply({
      origin: 'remote',
      changes: [{ collection: 't', id: 'a', value: { id: 'a', v: 9 } as Entity }],
    })
    expect(h.undo()).toBeUndefined()
    expect(h.value('a')).toBe(9)
  })

  it('restores deleted entities as the same objects', () => {
    const h = setup()
    h.put('a', 1)
    const before = h.docs().t!.a
    h.apply({ origin: 'local', changes: [{ collection: 't', id: 'a', value: null }] })
    h.undo()
    expect(h.docs().t!.a).toBe(before)
  })
})

describe('History.toJSON / fromJSON', () => {
  it('keeps undo and redo working after a save and restore', () => {
    const h = setup()
    h.put('a', 1, 'Add a')
    h.put('a', 2, 'Change a')
    h.put('b', 1, 'Add b')
    h.undo()
    h.reload()
    expect(h.history.peekUndoLabel()).toBe('Change a')
    expect(h.history.peekRedoLabel()).toBe('Add b')
    h.redo()
    expect(h.value('b')).toBe(1)
    h.undo()
    h.undo()
    expect(h.value('a')).toBe(1)
    h.reload()
    h.undo()
    expect(h.value('a')).toBeUndefined()
    expect(h.history.canUndo()).toBe(false)
  })

  it('stores only the last maxSteps undoable steps', () => {
    const h = setup()
    for (let v = 1; v <= 5; v++) h.put('a', v)
    h.reload(undefined, 2)
    h.undo()
    h.undo()
    expect(h.value('a')).toBe(3)
    expect(h.history.canUndo()).toBe(false)
  })

  it('upgrades saved entities, so undo matches a migrated document', () => {
    const h = setup()
    h.put('a', 1)
    h.put('a', 2)
    const addW = (e: Entity) => ({ ...e, w: 0 })
    h.migrate(addW)
    h.reload((_, v) => addW(v as Entity))
    h.undo()
    expect(h.docs().t!.a).toEqual({ id: 'a', v: 1, w: 0 })
  })

  it('refuses malformed data or entities that cannot be upgraded', () => {
    const h = setup()
    h.put('a', 1)
    const saved: unknown = JSON.parse(JSON.stringify(h.history.toJSON()))
    expect(History.fromJSON(saved, () => undefined)).toBeUndefined()
    expect(History.fromJSON({ v: 2 }, (_, v) => v as Entity)).toBeUndefined()
    expect(History.fromJSON(null, (_, v) => v as Entity)).toBeUndefined()
    const broken = { ...(saved as object), undoable: [99] }
    expect(History.fromJSON(broken, (_, v) => v as Entity)).toBeUndefined()
  })

  it('leaves out non-undoable and remote entries', () => {
    const h = setup()
    h.put('a', 1)
    h.apply({ origin: 'remote', changes: [{ collection: 't', id: 'r', value: { id: 'r' } }] })
    h.apply({
      origin: 'local',
      undoable: false,
      changes: [{ collection: 't', id: 'n', value: { id: 'n' } }],
    })
    expect(h.history.toJSON().entries.map((e) => e.seq)).toEqual([1])
  })
})
