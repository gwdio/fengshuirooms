import { describe, expect, it } from 'vitest'
import { itemCollection } from '../model/items.ts'
import { catalog } from './catalog.ts'
import { customItem, itemFromCatalog, itemResizable } from './place.ts'

describe('itemFromCatalog', () => {
  it('copies size, shape and category layer, centred at the drop point', () => {
    const entry = catalog.items.find((i) => i.id === 'rug-5x8')!
    const item = itemFromCatalog(catalog, entry, { x: 10, y: 20 })
    expect(item).toMatchObject({
      catalogId: 'rug-5x8',
      shape: 'rect',
      position: { x: 10, y: 20 },
      width: 96,
      height: 60,
      rotation: 0,
      layer: 'floor',
      tall: false,
      label: entry.name,
    })
  })

  it('produces items the collection accepts, for every catalog entry', () => {
    for (const entry of catalog.items) {
      const item = itemFromCatalog(catalog, entry, { x: 0, y: 0 })
      expect(itemCollection.parse(JSON.parse(JSON.stringify(item)))).toEqual(item)
    }
  })
})

describe('customItem', () => {
  it.each(['rect', 'oval'] as const)('makes a valid %s labelled with its shape', (shape) => {
    const item = customItem(shape, { x: 5, y: 6 })
    expect(item.catalogId).toBeUndefined()
    expect(item.label).toBe(shape === 'rect' ? 'Rectangle' : 'Oval')
    expect(item).toMatchObject({ shape, position: { x: 5, y: 6 }, rotation: 0, layer: 'furniture' })
    expect(itemCollection.parse(item)).toEqual(item)
  })
})

describe('itemResizable', () => {
  const at = { x: 0, y: 0 }
  it('allows custom shapes', () => {
    expect(itemResizable(customItem('rect', at), catalog)).toBe(true)
  })
  it('follows the catalog entry', () => {
    const bed = itemFromCatalog(catalog, catalog.items[0]!, at)
    expect(itemResizable(bed, catalog)).toBe(false)
    const flexible = { ...catalog, items: [{ ...catalog.items[0]!, resizable: true }] }
    expect(itemResizable(bed, flexible)).toBe(true)
  })
  it('allows pieces whose entry is gone from the catalog', () => {
    expect(itemResizable({ ...customItem('rect', at), catalogId: 'retired' }, catalog)).toBe(true)
  })
})
