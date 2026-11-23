import { describe, expect, it } from 'vitest'
import { entityHash } from './hash.ts'

describe('entityHash', () => {
  it('ignores key order and object identity', () => {
    const a = { id: 'w', start: { x: 0, y: 1 }, kind: 'wall' }
    const b = { kind: 'wall', start: { y: 1, x: 0 }, id: 'w' }
    expect(entityHash(a)).toBe(entityHash(b))
    expect(entityHash(a)).toBe(entityHash(JSON.parse(JSON.stringify(a))))
  })

  it('differs when content differs', () => {
    expect(entityHash({ id: 'w', v: 1 })).not.toBe(entityHash({ id: 'w', v: 2 }))
    expect(entityHash({ id: 'w', a: [1, 2] })).not.toBe(entityHash({ id: 'w', a: [2, 1] }))
  })

  it('treats undefined fields like missing ones, and null as no entity', () => {
    expect(entityHash({ id: 'w', x: undefined })).toBe(entityHash({ id: 'w' }))
    expect(entityHash(null)).toBeNull()
  })
})
