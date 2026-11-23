import { create } from 'zustand'
import type { DocSummary } from './docStorage.ts'

// The stored plans (id, name, last saved), most recently saved first. The persistence engine keeps
// it current; the plan menu reads it. A brand-new plan isn't listed until it's first saved.

export const usePlanIndex = create<{ plans: readonly DocSummary[] }>()(() => ({ plans: [] }))
