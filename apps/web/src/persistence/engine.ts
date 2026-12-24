import {
  hashString,
  isObject,
  newId,
  readSnapshot,
  upgradeEntity,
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
import { registeredSessionStates, type SessionContext, type SessionState } from './sessionState.ts'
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
//   save the current document and its session state (sessionState.ts), load the next one, then let
//   every session state enter it with what it saved last time (or nothing on a first visit).
//   Startup is the same minus the first step. The saved index is mirrored in usePlanIndex.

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
  /**
   * Hash of the open document's data as this tab last read or wrote it. Another tab may have saved
   * over it since (tabs don't merge yet); session state is only saved while storage still matches.
   */
  let syncedHash: number | undefined

  function load(id: string, raw: string, result: ReturnType<typeof readSnapshot>) {
    syncedHash = hashString(raw)
    if (result.problems.length > 0) {
      storage.backup(id, raw)
      notice.show(`Some of your plan couldn't be loaded: ${result.problems.join('; ')}.`)
    }
    preserved = result.preserved
    replaceDoc(id, result.collections)
  }

  /**
   * Saves the open document's session state, tied to a hash of its saved data. Call after flush.
   * Skipped if the document was never saved, has unsaved changes, or was saved over by another tab
   * since this tab last read or wrote it: this tab's history and view describe a different plan.
   */
  function saveSession() {
    if (sessionStates.length === 0 || dirty) return
    const docId = useDoc.getState().docId
    const raw = storage.read(docId)
    if (raw === null || hashString(raw) !== syncedHash) return
    const record: SessionRecord = {
      v: 1,
      planHash: hashString(raw),
      versions: Object.fromEntries(specs.map((s) => [s.name, s.version])),
      states: Object.fromEntries(sessionStates.map((s) => [s.key, s.leave()])),
    }
    try {
      storage.writeSession(docId, JSON.stringify(record))
    } catch {
      // Session state is a convenience; if storage is full, coming back is a first visit.
    }
  }

  /** Every session state enters the just-loaded document `id` with its saved state, if still valid. */
  function enter(id: string) {
    const raw = storage.read(id)
    const saved = raw === null ? undefined : storage.readSession(id)
    const record = isSessionRecord(saved) && saved.planHash === hashString(raw!) ? saved : undefined
    const ctx: SessionContext = {
      upgrade(collection, value) {
        const spec = specs.find((s) => s.name === collection)
        const from = record?.versions[collection]
        if (!spec || typeof from !== 'number' || from > spec.version) return undefined
        const entity = upgradeEntity(spec, from, value)
        return entity === 'no-migration' ? undefined : entity
      },
    }
    for (const state of sessionStates) state.enter(record?.states[state.key], ctx)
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
  let timer: ReturnType<typeof setTimeout> | undefined
  let dirty = false
  let failing = false

  enter(useDoc.getState().docId)
  refreshIndex()

  function flush() {
    clearTimeout(timer)
    if (!dirty) return
    const { docId, collections } = useDoc.getState()
    try {
      const data = JSON.stringify(writeSnapshot(collections, specs, preserved))
      storage.write({ id: docId, name: docName(collections), updatedAt: Date.now() }, data)
      syncedHash = hashString(data)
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

  /** Saves the document and its session state (page hidden or closed, switching away). */
  function saveAll() {
    flush()
    saveSession()
  }
  const onHide = () => {
    if (document.visibilityState === 'hidden') saveAll()
  }
  const hasDom = typeof window !== 'undefined'
  if (hasDom) {
    window.addEventListener('pagehide', saveAll)
    document.addEventListener('visibilitychange', onHide)
  }

  function openDoc(id: string): boolean {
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
    saveSession()
    load(id, raw, result)
    enter(id)
    storage.setActiveId(id)
    refreshIndex()
    return true
  }

  function createDoc(): string {
    saveAll()
    const id = newId()
    const collections = (opts.newDoc ?? (() => ({})))(storage.list().map((d) => d.name))
    try {
      const data = JSON.stringify(writeSnapshot(collections, specs))
      storage.write({ id, name: docName(collections), updatedAt: Date.now() }, data)
      syncedHash = hashString(data)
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
    storage.remove(id) // also its session state
    if (id === useDoc.getState().docId) {
      clearTimeout(timer)
      dirty = false // don't save the deleted plan back
      const next = storage.list()[0]
      // Nothing is saved for the deleted plan: its data is gone, so saveSession skips it.
      if (!next || !openDoc(next.id)) createDoc()
    }
    refreshIndex()
  }

  return {
    flush,
    openDoc,
    createDoc,
    deleteDoc,
    stop() {
      saveAll()
      stopChanges()
      stopSettings.forEach((stop) => stop())
      if (hasDom) {
        window.removeEventListener('pagehide', saveAll)
        document.removeEventListener('visibilitychange', onHide)
      }
    },
  }
}

/** What's saved per plan under `session:<id>`. */
interface SessionRecord {
  v: 1
  /** hashString of the plan's saved data when this was saved; any other value means it changed. */
  planHash: number
  /** Collection versions the saved entities were written with, for upgrading them. */
  versions: Record<string, number>
  states: Record<string, unknown>
}

function isSessionRecord(v: unknown): v is SessionRecord {
  return (
    isObject(v) &&
    v.v === 1 &&
    typeof v.planHash === 'number' &&
    isObject(v.versions) &&
    isObject(v.states)
  )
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
