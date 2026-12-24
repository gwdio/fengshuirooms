import type { Entity } from '@space-planner/core'

// Per-plan session state: things that aren't part of a plan but are worth getting back when you
// return to it (undo history, the view). Opening a plan is the same sequence every time, on
// startup or when switching:
//
//   1. every registered state `leave`s the open plan; what it hands back is saved for this browser
//      (key `session:<planId>`) with a hash of the plan's saved data
//   2. the next plan loads
//   3. every state `enter`s it with what it saved last time, or undefined on a first visit
//
// Saved state is ignored (first visit) if the plan's saved data has changed since, e.g. it was
// edited in another tab. Entities saved by an older app version are upgraded on the way in.
// The open plan's state is also saved when the page is hidden or closed.

export interface SessionContext {
  /** Upgrades an entity saved with this session to the current collection version; undefined if it can't. */
  upgrade(collection: string, value: unknown): Entity | undefined
}

export interface SessionState<T = unknown> {
  /** Storage key; keep it stable. */
  key: string
  /** What to restore on coming back (JSON-serializable). No side effects: also called on page hide. */
  leave(): T
  /** The plan has just loaded. Validate and restore `saved` (from storage), or set up as on a first visit (undefined). */
  enter(saved: unknown, ctx: SessionContext): void
}

const states: SessionState[] = []

export function registerSessionState<T>(state: SessionState<T>): void {
  if (states.some((s) => s.key === state.key)) {
    throw new Error(`Session state "${state.key}" registered twice`)
  }
  states.push(state as SessionState)
}

export function registeredSessionStates(): readonly SessionState[] {
  return states
}
