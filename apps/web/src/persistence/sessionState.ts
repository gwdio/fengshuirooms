// Per-plan session state: things that aren't part of a plan but are worth getting back when you
// return to it (undo history, the view). Switching plans is: every registered state `leave`s the
// current plan (handing back what to keep), the new plan loads exactly as on a fresh start, then
// every state `enter`s it with what it kept last time, or undefined on a first visit.
//
// Kept in memory per plan for now. Saving it per browser is roadmap "session persistence 2".

export interface SessionState<T = unknown> {
  /** Storage key; keep it stable. */
  key: string
  /** Leaving the open plan: return what to restore on coming back. */
  leave(): T
  /** The plan has just loaded. Restore `saved`, or (undefined) set up as on a first visit. */
  enter(saved: T | undefined): void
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
