import { describe, expect, it, vi } from 'vitest'
import {
  deleteEntities,
  duplicateEntities,
  isPaletteTool,
  paletteEntries,
  planBounds,
  registerFeature,
  type EditorFeature,
} from './features.ts'

// The registry is module state shared across tests in this file, so ids are unique per test.
function feature(id: string, owned: string[], extra: Partial<EditorFeature> = {}): EditorFeature {
  return {
    id,
    mode: 'room',
    owns: (e) => owned.includes(e),
    deleteIds: vi.fn<(ids: readonly string[]) => void>(),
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
    const entry = paletteEntry('thing')
    registerFeature(feature('c', [], { palette: [entry] }))
    expect(isPaletteTool('thing')).toBe(true)
    expect(isPaletteTool('nope')).toBe(false)
    expect(() => registerFeature(feature('c', []))).toThrow(/registered twice/)
    expect(() => registerFeature(feature('d', [], { palette: [entry] }))).toThrow(
      /registered twice/,
    )
  })

  it("offers each mode only its own features' entries", () => {
    registerFeature(feature('e', [], { mode: 'furniture', palette: [paletteEntry('chair')] }))
    expect(paletteEntries('furniture').map((p) => p.tool)).toEqual(['chair'])
    expect(paletteEntries('room').map((p) => p.tool)).not.toContain('chair')
    expect(paletteEntries().map((p) => p.tool)).toContain('chair')
  })

  it('routes duplicates to features that support them and collects the copies', () => {
    const f = feature('f', ['f1', 'f2'], { duplicateIds: (ids) => ids.map((i) => `${i}-copy`) })
    registerFeature(f)
    registerFeature(feature('g', ['g1'])) // can't duplicate: skipped
    expect(duplicateEntities(['g1', 'f2', 'f1'])).toEqual(['f2-copy', 'f1-copy'])
  })
})

function paletteEntry(tool: string) {
  return {
    id: tool,
    label: tool,
    description: '',
    hint: '',
    tool,
    Icon: () => null,
    ghost: () => null,
    drop: () => undefined,
  }
}
