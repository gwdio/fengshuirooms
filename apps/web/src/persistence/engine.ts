import {
  newId,
  readSnapshot,
  SnapshotError,
  writeSnapshot,
  type CollectionSpec,
  type DocCollections,
  type StoredCollection,
} from '@space-planner/core'
import { registeredCollections } from '../doc/collections.ts'
import { onChanges, replaceDoc, useDoc } from '../doc/docStore.ts'
import { useNoticeStore } from '../state/noticeStore.ts'
import { DocStorage, memoryStorage, type StorageLike } from './docStorage.ts'
import { registeredLocalSettings, type LocalSetting } from './localSettings.ts'
import { registeredSessionStates, type SessionState } from './sessionState.ts'
import { usePlanIndex } from './planIndex.ts'

// Persistence engine. It doesn't know about walls or any other feature: it restores and saves
// whatever collections and local settings are registered, driven by the document's change stream.
//
// - On start: restore local settings, then open the last document. Damaged entities are dropped
//   individually and unknown or newer collections are kept aside and written back (core snapshot
//   rules). If a document can't be read at all, a fresh one is started and the old data is left
//   untouched.
// - Then: every non-'load' change batch (local edits now; undo and remote changes later) schedules
//   a save. Saves are debounced and flushed when the page is hidden or closed.
// - The handle opens, creates, and deletes documents (the plan list). Switching is a fixed sequence:
//   save the current document, let every session state leave it (kept in memory by document id),
//   load the next one exactly as on startup, then let every session state enter it with what it
//   kept (or nothing on a first visit). The saved index is mirrored in usePlanIndex for the UI.

export interface PersistenceOptions {
  storage?: StorageLike
  collections?: readonly CollectionSpec[]
  localSettings?: readonly LocalSetting[]
  sessionStates?: readonly SessionState[]
  /** Display name for the document index (the plan list). */
  docName?: (collections: DocCollections) => string
  /** Contents of a newly created document, given the names already in use. */
  newDoc?: (takenNames: readonly string[]) => DocCollections
  saveDelayMs?: number
}

export interface PersistenceHandle {
  /** Saves now if anything is pending. */
  flush(): void
  /** Saves the current document, then opens `id`. Returns false (with a notice) if it can't. */
  openDoc(id: string): boolean
  /** Saves the current document, then creates, stores, and opens a new one. Returns its id. */
  createDoc(): string
  /** Deletes a stored document. Deleting the open one opens the most recent other (or a new one). */
  deleteDoc(id: string): void
  stop(): void
}

export function initPersistence(opts: PersistenceOptions = {}): PersistenceHandle {
  const storage = new DocStorage(opts.storage ?? browserStorage())
  const specs = opts.collections ?? registeredCollections()
  const settings = opts.localSettings ?? registeredLocalSettings()
  const sessionStates = opts.sessionStates ?? registeredSessionStates()
  /** Session state left behind in each document, by document id then state key. */
  const kept = new Map<string, Record<string, unknown>>()
  const docName = opts.docName ?? (() => 'Untitled plan')
  const notice = useNoticeStore.getState()

  const stopSettings = settings.map((setting) => {
    const stored = setting.parse(storage.readLocal(setting.key))
    if (stored !== undefined) setting.set(stored)
    return setting.subscribe(() => {
      try {
        storage.writeLocal(setting.key, setting.get())
      } catch {
        // Settings are a convenience; failing to save one isn't worth a notice.
      }
    })
  })

  let preserved: Record<string, StoredCollection> = {}
  const refreshIndex = () => usePlanIndex.setState({ plans: storage.list() })

  /** Opens a stored document already read with readSnapshot. */
  function load(id: string, raw: string, result: ReturnType<typeof readSnapshot>) {
    if (result.problems.length > 0) {
      storage.backup(id, raw)
      notice.show(`Some of your plan couldn't be loaded: ${result.problems.join('; ')}.`)
    }
    preserved = result.preserved
    replaceDoc(id, result.collections)
  }

  /** Session states leave the open document; `keep: false` discards what they hand back. */
  function leave(keep = true) {
    const docId = useDoc.getState().docId
    const out: Record<string, unknown> = {}
    for (const state of sessionStates) out[state.key] = state.leave()
    if (keep) kept.set(docId, out)
  }

  function enter(id: string) {
    const saved = kept.get(id)
    for (const state of sessionStates) state.enter(saved?.[state.key])
  }

  const startId = storage.activeId() ?? storage.list()[0]?.id
  const startRaw = startId ? storage.read(startId) : null
  if (startId && startRaw !== null) {
    try {
      load(startId, startRaw, readSnapshot(startRaw, specs))
    } catch (e) {
      if (!(e instanceof SnapshotError)) throw e
      // A fresh document has a new id, so saving it can never overwrite the unreadable one.
      notice.show(
        `Couldn't open your last plan (${e.message}). Starting a new one; the old data is kept.`,
      )
    }
  }
  refreshIndex()

  let timer: ReturnType<typeof setTimeout> | undefined
  let dirty = false
  let failing = false

  function flush() {
    clearTimeout(timer)
    if (!dirty) return
    const { docId, collections } = useDoc.getState()
    try {
      const data = JSON.stringify(writeSnapshot(collections, specs, preserved))
      storage.write({ id: docId, name: docName(collections), updatedAt: Date.now() }, data)
      storage.setActiveId(docId)
      dirty = false
      refreshIndex()
      if (failing) {
        failing = false
        useNoticeStore.getState().dismiss()
      }
    } catch {
      failing = true
      useNoticeStore
        .getState()
        .show("Couldn't save your plan. Browser storage may be full. Recent changes aren't stored.")
    }
  }

  const stopChanges = onChanges(({ origin }) => {
    if (origin === 'load') return
    dirty = true
    clearTimeout(timer)
    timer = setTimeout(flush, opts.saveDelayMs ?? 400)
  })

  const onHide = () => {
    if (document.visibilityState === 'hidden') flush()
  }
  const hasDom = typeof window !== 'undefined'
  if (hasDom) {
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onHide)
  }

  function openDoc(id: string, keepCurrent = true): boolean {
    if (id === useDoc.getState().docId) return true
    flush()
    const raw = storage.read(id)
    if (raw === null) {
      refreshIndex()
      notice.show("That plan couldn't be found. It may have been deleted in another tab.")
      return false
    }
    let result: ReturnType<typeof readSnapshot>
    try {
      result = readSnapshot(raw, specs)
    } catch (e) {
      if (!(e instanceof SnapshotError)) throw e
      notice.show(`Couldn't open that plan (${e.message}). Its data is left untouched.`)
      return false
    }
    leave(keepCurrent)
    load(id, raw, result)
    enter(id)
    storage.setActiveId(id)
    refreshIndex()
    return true
  }

  function createDoc(keepCurrent = true): string {
    flush()
    leave(keepCurrent)
    const id = newId()
    const collections = (opts.newDoc ?? (() => ({})))(storage.list().map((d) => d.name))
    try {
      const data = JSON.stringify(writeSnapshot(collections, specs))
      storage.write({ id, name: docName(collections), updatedAt: Date.now() }, data)
      storage.setActiveId(id)
    } catch {
      // Storage is full: the plan still opens, and saving it will show the usual notice.
    }
    preserved = {}
    replaceDoc(id, collections)
    enter(id)
    refreshIndex()
    return id
  }

  function deleteDoc(id: string): void {
    storage.remove(id)
    kept.delete(id)
    if (id === useDoc.getState().docId) {
      clearTimeout(timer)
      dirty = false // don't save the deleted plan back
      const next = storage.list()[0]
      if (!next || !openDoc(next.id, false)) createDoc(false)
    }
    refreshIndex()
  }

  return {
    flush,
    openDoc,
    createDoc,
    deleteDoc,
    stop() {
      flush()
      stopChanges()
      stopSettings.forEach((stop) => stop())
      if (hasDom) {
        window.removeEventListener('pagehide', flush)
        document.removeEventListener('visibilitychange', onHide)
      }
    },
  }
}

function browserStorage(): StorageLike {
  try {
    const ls = window.localStorage
    const probe = 'space-planner:probe'
    ls.setItem(probe, '1')
    ls.removeItem(probe)
    return ls
  } catch {
    useNoticeStore
      .getState()
      .show("This browser is blocking storage, so plans won't be saved after you close the tab.")
    return memoryStorage()
  }
}
