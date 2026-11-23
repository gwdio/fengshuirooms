import { forgetHistory } from '../doc/history.ts'
import { showPlan } from '../editor/viewport.ts'
import type { PersistenceHandle } from './engine.ts'

// Plan list actions for the UI. The engine does the storage work; this adds what the editor does
// around a switch: frame the newly opened plan (the view isn't remembered per plan yet) and forget
// the undo history of a deleted plan.

let engine: PersistenceHandle | undefined

/** Called once from boot.ts with the running persistence engine. */
export function bindPlans(handle: PersistenceHandle): void {
  engine = handle
}

function required(): PersistenceHandle {
  if (!engine) throw new Error('Persistence not started')
  return engine
}

export function openPlan(id: string): void {
  if (required().openDoc(id)) showPlan()
}

/** Creates a new plan, opens it, and returns its id. */
export function createPlan(): string {
  const id = required().createDoc()
  showPlan()
  return id
}

export function deletePlan(id: string): void {
  forgetHistory(id)
  const docs = required()
  docs.deleteDoc(id)
  showPlan()
}
