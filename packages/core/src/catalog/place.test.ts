import { describe, expect, it } from 'vitest'
import { itemCollection } from '../model/items.ts'
import { catalog } from './catalog.ts'
import { itemFromCatalog } from './place.ts'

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
