import { createWall, wallCollection } from '@space-planner/core'
import { beforeEach, describe, expect, it } from 'vitest'
import { commitCollection, getCollection, replaceDoc } from './docStore.ts'
import { forgetHistory, redo, undo, useHistory } from './history.ts'

const W = wallCollection.name
const w1 = createWall({ x: 0, y: 0 }, { x: 96, y: 0 })!
const w2 = createWall({ x: 96, y: 0 }, { x: 96, y: 48 })!
/** Re-reading a plan from storage gives equal entities that are new objects. */
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

let seq = 0
let a: string
let b: string
beforeEach(() => {
  a = `a${++seq}`
  b = `b${seq}`
  replaceDoc(a, {})
  forgetHistory(a)
})

describe('history across plans', () => {
  it('keeps a plan history while another plan is open, and works on switching back', () => {
    commitCollection(W, [w1], { label: 'Add wall' })
    commitCollection(W, [w1, w2], { label: 'Add wall' })
    const saved = copy({ [W]: getCollection(W) })
    replaceDoc(b, {})
    expect(useHistory.getState().canUndo).toBe(false)
    undo() // nothing to undo in b
    expect(getCollection(W)).toEqual({})
    replaceDoc(a, saved)
    expect(useHistory.getState().canUndo).toBe(true)
    undo()
    expect(Object.keys(getCollection(W))).toEqual([w1.id])
    redo()
    expect(Object.keys(getCollection(W))).toEqual([w1.id, w2.id])
  })

  it('an edit in another plan replaces the history', () => {
    commitCollection(W, [w1])
    const saved = copy({ [W]: getCollection(W) })
    replaceDoc(b, {})
    commitCollection(W, [w2])
    expect(useHistory.getState().canUndo).toBe(true)
    replaceDoc(a, saved)
    expect(useHistory.getState().canUndo).toBe(false)
  })

  it('forgets the history of a deleted plan', () => {
    commitCollection(W, [w1])
    forgetHistory(a)
    expect(useHistory.getState().canUndo).toBe(false)
  })
})
