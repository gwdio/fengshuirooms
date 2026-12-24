import { isObject } from './collection.ts'
import type { AppliedBatch, ChangeBatch, DocCollections, Entity, EntityChange } from './doc.ts'
import { currentValues, invertChanges } from './doc.ts'
import { entityHash } from './hash.ts'

// Undo/redo as forward commits, like `git revert`. The log is append-only: undoing an edit applies
// a new batch (origin 'undo') containing its inverse, and redoing applies the inverse of that undo
// (origin 'redo'). Nothing is ever popped off or rewritten, so undo and redo travel through
// persistence and (later) sync exactly like edits.
//
// Undo is selective: an entity is only reverted if it still holds exactly the value the original
// edit gave it. If something else changed it since (later: another person), that entity is left
// alone instead of being clobbered. If nothing in an edit can be reverted, it's skipped. "Exactly"
// is by content hash, so it still holds after the document is re-read from storage (e.g. switching
// to another plan and back), when every entity is a new object.
//
// History doesn't react to 'load' batches: which document a history belongs to, and when to clear
// it, is up to the caller.

export interface HistoryEntry {
  /** Position in the log (stable for the session). */
  seq: number
  origin: AppliedBatch['origin']
  label?: string
  changes: readonly EntityChange[]
  previous: AppliedBatch['previous']
  /** entityHash of each change's value, to check it's still in place when reverting. */
  hashes: readonly (number | null)[]
  /** For undo/redo entries: the entry this one reverted. */
  reverts?: number
  at: number
}

const MAX_ENTRIES = 1000

/** A saved history (History.toJSON): only what undo and redo need. JSON-safe. */
export interface SavedHistory {
  v: 1
  nextSeq: number
  /** Entries still reachable from undo or redo, oldest first. */
  entries: SavedEntry[]
  /** Seqs, most recent last. */
  undoable: number[]
  redoable: number[]
}

interface SavedEntry {
  seq: number
  origin: 'local' | 'undo' | 'redo'
  label?: string
  changes: { collection: string; id: string; value: unknown }[]
  previous: unknown[]
  reverts?: number
  at: number
}

/**
 * Brings an entity saved with a history up to the current collection version and validates it.
 * Returns undefined if it can't; the whole history is then dropped rather than half-restored.
 */
export type UpgradeEntity = (collection: string, value: unknown) => Entity | undefined

export class History {
  private entries: HistoryEntry[] = []
  private nextSeq = 1
  /** Entries that can be undone, most recent last. */
  private undoable: HistoryEntry[] = []
  /** Undo entries that can be redone, most recent last. */
  private redoable: HistoryEntry[] = []
  /** Set while applying an undo/redo so record() knows which entry it reverts. */
  private reverting: HistoryEntry | undefined

  /** Call with every applied batch, in order. */
  record(batch: AppliedBatch): void {
    if (batch.origin === 'load') return
    const entry: HistoryEntry = {
      seq: this.nextSeq++,
      origin: batch.origin,
      label: batch.label,
      changes: batch.changes,
      previous: batch.previous,
      hashes: batch.changes.map((c) => entityHash(c.value)),
      reverts: this.reverting?.seq,
      at: Date.now(),
    }
    this.entries.push(entry)
    if (this.entries.length > MAX_ENTRIES) this.entries.shift()

    if (batch.undoable === false) return // logged only; doesn't touch undo or redo
    if (batch.origin === 'local') {
      this.undoable.push(entry)
      this.redoable = [] // a new edit makes redo meaningless, as in any editor
    } else if (batch.origin === 'undo') {
      this.redoable.push(entry)
    } else if (batch.origin === 'redo') {
      this.undoable.push(entry)
    }
    // 'remote' entries are logged but are never undone by this client.
    if (this.undoable.length > MAX_ENTRIES) this.undoable.shift()
  }

  canUndo(): boolean {
    return this.undoable.length > 0
  }

  canRedo(): boolean {
    return this.redoable.length > 0
  }

  peekUndoLabel(): string | undefined {
    return this.undoable.at(-1)?.label
  }

  peekRedoLabel(): string | undefined {
    return stripUndoOrUndefined(this.redoable.at(-1)?.label)
  }

  /**
   * The batch that undoes the most recent undoable entry, or undefined. Apply it with
   * `applyReverting`, so the resulting entry is linked to what it reverts.
   */
  undoBatch(
    collections: DocCollections,
  ): { batch: ChangeBatch; reverts: HistoryEntry } | undefined {
    return this.revertFrom(this.undoable, 'undo', collections)
  }

  redoBatch(
    collections: DocCollections,
  ): { batch: ChangeBatch; reverts: HistoryEntry } | undefined {
    return this.revertFrom(this.redoable, 'redo', collections)
  }

  /** Applies a batch from undoBatch/redoBatch via `apply`, recording its link to the reverted entry. */
  applyReverting(reverts: HistoryEntry, apply: () => void): void {
    this.reverting = reverts
    try {
      apply()
    } finally {
      this.reverting = undefined
    }
  }

  /** The full append-only log, oldest first. */
  log(): readonly HistoryEntry[] {
    return this.entries
  }

  clear(): void {
    this.entries = []
    this.undoable = []
    this.redoable = []
  }

  /**
   * The history to save between sessions: the last `maxSteps` undoable steps and everything
   * redoable. Remote entries and older steps are left out; hashes are recomputed on restore.
   */
  toJSON(maxSteps = 200): SavedHistory {
    const undoable = this.undoable.slice(-maxSteps)
    const keep = new Set([...undoable, ...this.redoable])
    const entries = this.entries
      .filter((e) => keep.has(e))
      .map((e): SavedEntry => ({
        seq: e.seq,
        origin: e.origin as SavedEntry['origin'],
        ...(e.label !== undefined && { label: e.label }),
        changes: e.changes.map((c) => ({ collection: c.collection, id: c.id, value: c.value })),
        previous: [...e.previous],
        ...(e.reverts !== undefined && { reverts: e.reverts }),
        at: e.at,
      }))
    return {
      v: 1,
      nextSeq: this.nextSeq,
      entries,
      undoable: undoable.map((e) => e.seq),
      redoable: this.redoable.map((e) => e.seq),
    }
  }

  /**
   * Restores a saved history, upgrading every saved entity to the current collection versions.
   * Returns undefined if the data is malformed or any entity can't be upgraded.
   */
  static fromJSON(data: unknown, upgrade: UpgradeEntity): History | undefined {
    if (!isObject(data) || data.v !== 1 || typeof data.nextSeq !== 'number') return undefined
    if (!Array.isArray(data.entries) || !isSeqList(data.undoable) || !isSeqList(data.redoable)) {
      return undefined
    }
    const bySeq = new Map<number, HistoryEntry>()
    for (const raw of data.entries) {
      const entry = restoreEntry(raw, upgrade)
      if (!entry || bySeq.has(entry.seq)) return undefined
      bySeq.set(entry.seq, entry)
    }
    const pick = (seqs: number[]) => seqs.map((s) => bySeq.get(s))
    const undoable = pick(data.undoable)
    const redoable = pick(data.redoable)
    if (undoable.includes(undefined) || redoable.includes(undefined)) return undefined

    const history = new History()
    history.entries = [...bySeq.values()].sort((a, b) => a.seq - b.seq)
    history.undoable = undoable as HistoryEntry[]
    history.redoable = redoable as HistoryEntry[]
    history.nextSeq = Math.max(data.nextSeq, (history.entries.at(-1)?.seq ?? 0) + 1)
    return history
  }

  private revertFrom(
    stack: HistoryEntry[],
    origin: 'undo' | 'redo',
    collections: DocCollections,
  ): { batch: ChangeBatch; reverts: HistoryEntry } | undefined {
    while (stack.length > 0) {
      const entry = stack.pop()!
      const current = currentValues(collections, entry.changes)
      // Only revert entities still exactly as this entry left them.
      const keep = entry.changes.map(
        (c, i) => current[i] === c.value || entityHash(current[i]) === entry.hashes[i],
      )
      const changes = entry.changes.filter((_, i) => keep[i])
      const previous = entry.previous.filter((_, i) => keep[i])
      if (changes.length === 0) continue // everything was changed since; nothing to revert
      const label = origin === 'undo' ? `Undo ${entry.label ?? 'edit'}` : stripUndo(entry.label)
      return { batch: { origin, label, changes: invertChanges(changes, previous) }, reverts: entry }
    }
    return undefined
  }
}

function stripUndo(label: string | undefined): string {
  return label?.startsWith('Undo ') ? label.slice(5) : (label ?? 'edit')
}

function stripUndoOrUndefined(label: string | undefined): string | undefined {
  return label === undefined ? undefined : stripUndo(label)
}

function isSeqList(v: unknown): v is number[] {
  return Array.isArray(v) && v.every((s) => Number.isInteger(s))
}

function restoreEntry(raw: unknown, upgrade: UpgradeEntity): HistoryEntry | undefined {
  if (!isObject(raw) || !Number.isInteger(raw.seq) || typeof raw.at !== 'number') return undefined
  if (raw.origin !== 'local' && raw.origin !== 'undo' && raw.origin !== 'redo') return undefined
  if (raw.label !== undefined && typeof raw.label !== 'string') return undefined
  if (raw.reverts !== undefined && !Number.isInteger(raw.reverts)) return undefined
  if (!Array.isArray(raw.changes) || !Array.isArray(raw.previous)) return undefined
  if (raw.changes.length !== raw.previous.length) return undefined

  const changes: EntityChange[] = []
  const previous: (Entity | null)[] = []
  for (let i = 0; i < raw.changes.length; i++) {
    const c: unknown = raw.changes[i]
    if (!isObject(c) || typeof c.collection !== 'string' || typeof c.id !== 'string') {
      return undefined
    }
    const value = restoreValue(c.collection, c.value, c.id, upgrade)
    const prev = restoreValue(c.collection, raw.previous[i], c.id, upgrade)
    if (value === undefined || prev === undefined) return undefined
    changes.push({ collection: c.collection, id: c.id, value })
    previous.push(prev)
  }
  return {
    seq: raw.seq as number,
    origin: raw.origin,
    ...(raw.label !== undefined && { label: raw.label as string }),
    changes,
    previous,
    hashes: changes.map((c) => entityHash(c.value)),
    ...(raw.reverts !== undefined && { reverts: raw.reverts as number }),
    at: raw.at,
  }
}

/** null stays null (no entity); anything else must upgrade to a valid entity with the same id. */
function restoreValue(
  collection: string,
  value: unknown,
  id: string,
  upgrade: UpgradeEntity,
): Entity | null | undefined {
  if (value === null) return null
  const entity = upgrade(collection, value)
  return entity && entity.id === id ? entity : undefined
}
