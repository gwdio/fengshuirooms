import { describe, expect, it } from 'vitest'
import type { PlacedItem } from './entities.ts'
import {
  DUPLICATE_OFFSET,
  duplicateItems,
  itemCollection,
  itemCorners,
  labelPlacement,
  readableAngle,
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
    expect(normalizeRotation(89.99999999)).toBe(90)
    expect(normalizeRotation(359.9999999)).toBe(0)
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

describe('labelPlacement', () => {
  const rect = (rotation: number) => ({ shape: 'rect' as const, rotation })
  const text = { width: 50, height: 13 }

  it('stays horizontal whenever it fits, however the item is turned', () => {
    for (const r of [0, 30, 90, 135, 180, 270]) {
      expect(labelPlacement(rect(r), { width: 192, height: 96 }, text)?.angle).toBe(0)
    }
  })

  it('otherwise runs along the longer side, never upside down', () => {
    const shelf = { width: 144, height: 40 } // too thin for a horizontal label once turned
    expect(labelPlacement(rect(90), shelf, text)).toEqual({ angle: -90, maxLength: 140 })
    expect(labelPlacement(rect(270), shelf, text)?.angle).toBe(-90)
    expect(labelPlacement(rect(135), shelf, text)?.angle).toBe(-45)
    expect(labelPlacement(rect(45), shelf, text)?.angle).toBe(45)
    // Deeper than wide: along the depth.
    expect(labelPlacement(rect(0), { width: 40, height: 144 }, text)?.angle).toBe(-90)
  })

  it('truncates when even the long side is short, and gives up when too thin', () => {
    expect(labelPlacement(rect(0), { width: 30, height: 20 }, text)).toEqual({
      angle: 0,
      maxLength: 26,
    })
    expect(labelPlacement(rect(0), { width: 100, height: 10 }, text)).toBeUndefined()
  })

  it('checks ovals against the ellipse, not its box', () => {
    // The box would fit 50 × 13 at the corners of a 56 × 40 box, the ellipse doesn't.
    expect(labelPlacement({ shape: 'oval', rotation: 0 }, { width: 56, height: 40 }, text)).toEqual(
      { angle: 0, maxLength: expect.closeTo(40.8, 5) as number },
    )
  })

  it('readableAngle maps any direction into [-90, 90), vertical reading bottom to top', () => {
    expect([0, 90, 91, 180, 269, 270, 271, -90].map(readableAngle)).toEqual([
      0, -90, -89, 0, 89, -90, -89, -90,
    ])
  })
})
