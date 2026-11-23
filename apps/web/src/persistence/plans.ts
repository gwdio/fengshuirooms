import type { PersistenceHandle } from './engine.ts'

// Plan list actions for the UI, backed by the running persistence engine.

let engine: PersistenceHandle | undefined

/** Called once from boot.ts with the running persistence engine. */
export function bindPlans(handle: PersistenceHandle): void {
  engine = handle
}

function required(): PersistenceHandle {
  if (!engine) throw new Error('Persistence not started')
  return engine
}

export const openPlan = (id: string): void => void required().openDoc(id)
/** Creates a new plan, opens it, and returns its id. */
export const createPlan = (): string => required().createDoc()
export const deletePlan = (id: string): void => required().deleteDoc(id)
