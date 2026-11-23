import { createWall, wallCollection } from '@space-planner/core'
import { beforeEach, describe, expect, it } from 'vitest'
import { commitCollection, getCollection, replaceDoc } from './docStore.ts'
import { redo, restoreHistory, takeHistory, undo, useHistory } from './history.ts'

const W = wallCollection.name
const w1 = createWall({ x: 0, y: 0 }, { x: 96, y: 0 })!
const w2 = createWall({ x: 96, y: 0 }, { x: 96, y: 48 })!
/** Re-reading a plan from storage gives equal entities that are new objects. */
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

beforeEach(() => replaceDoc('a', {}))

describe('history across plan switches', () => {
  it('starts empty whenever a plan loads', () => {
    commitCollection(W, [w1])
    replaceDoc('b', {})
    expect(useHistory.getState().canUndo).toBe(false)
  })

  it('a history handed back after reloading its plan still undoes and redoes', () => {
    commitCollection(W, [w1], { label: 'Add wall' })
    commitCollection(W, [w1, w2], { label: 'Add wall' })
    const saved = copy({ [W]: getCollection(W) })
    const kept = takeHistory()
    replaceDoc('b', {})
    replaceDoc('a', saved)
    restoreHistory(kept)
    expect(useHistory.getState().canUndo).toBe(true)
    undo()
    expect(Object.keys(getCollection(W))).toEqual([w1.id])
    redo()
    expect(Object.keys(getCollection(W))).toEqual([w1.id, w2.id])
  })
})
