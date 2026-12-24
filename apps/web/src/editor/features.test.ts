import { describe, expect, it, vi } from 'vitest'
import {
  deleteEntities,
  isPaletteTool,
  planBounds,
  registerFeature,
  type EditorFeature,
} from './features.ts'

// The registry is module state shared across tests in this file, so ids are unique per test.
function feature(id: string, owned: string[], extra: Partial<EditorFeature> = {}): EditorFeature {
  return {
    id,
    owns: (e) => owned.includes(e),
    deleteIds: vi.fn(),
    bounds: () => [{ x: owned.length, y: 0 }],
    ...extra,
  }
}

describe('feature registry', () => {
  it('routes deletes to the feature that owns each id', () => {
    const a = feature('a', ['a1', 'a2'])
    const b = feature('b', ['b1'])
    registerFeature(a)
    registerFeature(b)
    deleteEntities(['a1', 'b1', 'a2', 'nobody'])
    expect(a.deleteIds).toHaveBeenCalledWith(['a1', 'a2'])
    expect(b.deleteIds).toHaveBeenCalledWith(['b1'])
    expect(planBounds()).toEqual([
      { x: 2, y: 0 },
      { x: 1, y: 0 },
    ])
  })

  it('refuses duplicate features and duplicate palette tools', () => {
    const entry = {
      id: 'thing',
      label: 'Thing',
      description: '',
      hint: '',
      tool: 'thing',
      Icon: () => null,
      ghost: () => null,
      drop: () => undefined,
    }
    registerFeature(feature('c', [], { palette: [entry] }))
    expect(isPaletteTool('thing')).toBe(true)
    expect(isPaletteTool('nope')).toBe(false)
    expect(() => registerFeature(feature('c', []))).toThrow(/registered twice/)
    expect(() => registerFeature(feature('d', [], { palette: [entry] }))).toThrow(
      /registered twice/,
    )
  })
})
