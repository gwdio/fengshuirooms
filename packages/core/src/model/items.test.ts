import { describe, expect, it } from 'vitest'
import type { PlacedItem } from './entities.ts'
import {
  DUPLICATE_OFFSET,
  duplicateItems,
  itemCollection,
  itemCorners,
  MIN_ITEM_SIZE,
  normalizeRotation,
  snapRotation,
  transformItem,
  translateItems,
} from './items.ts'

const item = (over: Partial<PlacedItem> = {}): PlacedItem => ({
  id: 'a',
  shape: 'rect',
  position: { x: 0, y: 0 },
  width: 40,
  height: 20,
  rotation: 0,
  layer: 'furniture',
  tall: false,
  ...over,
})

describe('itemCollection.parse', () => {
  it('round-trips a valid item', () => {
    const it_ = item({ catalogId: 'desk', label: 'Desk', color: '#abc', frontFace: 'south' })
    expect(itemCollection.parse(JSON.parse(JSON.stringify(it_)))).toEqual(it_)
  })

  it('rejects bad shapes, layers, sizes and fields', () => {
    expect(itemCollection.parse({ ...item(), shape: 'hexagon' })).toBeUndefined()
    expect(itemCollection.parse({ ...item(), layer: 'ceiling' })).toBeUndefined()
    expect(itemCollection.parse({ ...item(), width: 0 })).toBeUndefined()
    expect(itemCollection.parse({ ...item(), height: Number.NaN })).toBeUndefined()
    expect(itemCollection.parse({ ...item(), tall: 'yes' })).toBeUndefined()
    expect(itemCollection.parse({ ...item(), label: 3 })).toBeUndefined()
    expect(itemCollection.parse({ ...item(), frontFace: 'up' })).toBeUndefined()
    expect(itemCollection.parse({ ...item(), position: { x: 1 } })).toBeUndefined()
  })

  it('normalizes rotation and drops unknown fields', () => {
    expect(itemCollection.parse({ ...item(), rotation: -90, extra: 1 })).toEqual(
      item({ rotation: 270 }),
    )
  })
})

describe('rotation', () => {
  it('normalizes into [0, 360)', () => {
    expect(normalizeRotation(360)).toBe(0)
    expect(normalizeRotation(-15)).toBe(345)
    expect(Object.is(normalizeRotation(-360), 0)).toBe(true)
  })

  it('snaps to 15° steps', () => {
    expect(snapRotation(7)).toBe(0)
    expect(snapRotation(8)).toBe(15)
    expect(snapRotation(-8)).toBe(345)
    expect(snapRotation(358)).toBe(0)
  })
})

describe('itemCorners', () => {
  it('rotates corners around the centre', () => {
    const c = itemCorners(item({ position: { x: 100, y: 100 }, rotation: 90 }))
    // Width 40 runs vertically after a 90° clockwise turn.
    const xs = c.map((p) => Math.round(p.x))
    const ys = c.map((p) => Math.round(p.y))
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([90, 110])
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([80, 120])
  })
})

describe('edits', () => {
  it('translates only the given items', () => {
    const a = item()
    const b = item({ id: 'b' })
    const [a2, b2] = translateItems([a, b], ['a'], { x: 5, y: -5 })
    expect(a2!.position).toEqual({ x: 5, y: -5 })
    expect(b2).toBe(b)
  })

  it('duplicates with new ids and an offset', () => {
    const [copy] = duplicateItems([item(), item({ id: 'b' })], ['a'])
    expect(copy!.id).not.toBe('a')
    expect(copy!.position).toEqual({ x: DUPLICATE_OFFSET, y: DUPLICATE_OFFSET })
  })

  it('clamps transforms to the minimum size', () => {
    const t = transformItem(item(), {
      position: { x: 1, y: 2 },
      width: -3,
      height: 30,
      rotation: 375,
    })
    expect(t).toMatchObject({
      width: MIN_ITEM_SIZE,
      height: 30,
      rotation: 15,
      position: { x: 1, y: 2 },
    })
  })
})
