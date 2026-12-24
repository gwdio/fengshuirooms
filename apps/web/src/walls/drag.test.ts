import { createWall, toEntityMap, wallCollection } from '@space-planner/core'
import { beforeEach, describe, expect, it } from 'vitest'
import { applyBatch, commitCollection, replaceDoc } from '../doc/docStore.ts'
import { useDeleteZone } from '../editor/deleteZone.ts'
import { setDrag, useEditDrag } from './drag.ts'

const W = wallCollection.name
const w1 = createWall({ x: 0, y: 0 }, { x: 96, y: 0 })!
const w2 = createWall({ x: 96, y: 0 }, { x: 96, y: 48 })!

beforeEach(() => {
  replaceDoc('doc', { [W]: toEntityMap([w1, w2]) })
  setDrag(null)
})

describe('wall drags', () => {
  it('cancels a drag when its walls change remotely, but not for local edits', () => {
    setDrag({
      kind: 'walls',
      ids: [w1.id],
      startScreen: { x: 0, y: 0 },
      snap: null,
      outside: false,
    })
    commitCollection(W, [w1, { ...w2, thickness: 6 }])
    expect(useEditDrag.getState().drag).not.toBeNull()
    applyBatch({ origin: 'remote', changes: [{ collection: W, id: w1.id, value: { ...w1 } }] })
    expect(useEditDrag.getState().drag).toBeNull()
  })

  it('arms the delete zone while dragged off the canvas', () => {
    const drag = { kind: 'walls' as const, ids: [w1.id], startScreen: { x: 0, y: 0 }, snap: null }
    setDrag({ ...drag, outside: false })
    expect(useDeleteZone.getState().armed).toBe(false)
    setDrag({ ...drag, outside: true })
    expect(useDeleteZone.getState().armed).toBe(true)
    setDrag(null)
    expect(useDeleteZone.getState().armed).toBe(false)
  })
})
