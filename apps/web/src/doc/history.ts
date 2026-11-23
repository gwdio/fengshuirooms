import { History } from '@space-planner/core'
import { create } from 'zustand'
import { applyBatch, onChanges, useDoc } from './docStore.ts'

// Undo/redo for the open document: core's append-only History fed by the change stream. Undo and
// redo apply new batches (origin 'undo'/'redo'), so they're saved, and later synced, like edits.
//
// One history at a time, belonging to one plan, in memory only (not persisted yet, and never part of
// the plan itself). Opening another plan leaves it dormant: Undo/Redo are disabled there, and
// switching back brings it back intact. The first edit in another plan replaces it.

const history = new History()
/** The plan this history belongs to. */
let historyDocId: string | undefined

function dormant(): boolean {
  return historyDocId !== undefined && historyDocId !== useDoc.getState().docId
}

interface HistoryState {
  canUndo: boolean
  canRedo: boolean
  /** Label of what undo/redo would do next, e.g. "Move corner". */
  undoLabel?: string
  redoLabel?: string
}

export const useHistory = create<HistoryState>()(() => ({ canUndo: false, canRedo: false }))

function publish() {
  if (dormant()) {
    useHistory.setState({
      canUndo: false,
      canRedo: false,
      undoLabel: undefined,
      redoLabel: undefined,
    })
    return
  }
  useHistory.setState({
    canUndo: history.canUndo(),
    canRedo: history.canRedo(),
    undoLabel: history.peekUndoLabel(),
    redoLabel: history.peekRedoLabel(),
  })
}

onChanges((batch) => {
  if (batch.origin !== 'load') {
    if (dormant()) history.clear() // an edit in another plan replaces this history
    historyDocId = useDoc.getState().docId
    history.record(batch)
  }
  publish()
})

/** Forgets the history if it belongs to `docId` (e.g. that plan was deleted). */
export function forgetHistory(docId: string): void {
  if (historyDocId !== docId) return
  history.clear()
  historyDocId = undefined
  publish()
}

export function undo(): void {
  if (dormant()) return
  const next = history.undoBatch(useDoc.getState().collections)
  if (next) history.applyReverting(next.reverts, () => applyBatch(next.batch))
  publish()
}

export function redo(): void {
  if (dormant()) return
  const next = history.redoBatch(useDoc.getState().collections)
  if (next) history.applyReverting(next.reverts, () => applyBatch(next.batch))
  publish()
}

/** The append-only log, for debugging and a future history panel. */
export function historyLog() {
  return history.log()
}
