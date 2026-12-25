import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { useApp } from './harness.ts'

// Custom rectangle / oval pieces and the item properties section: label, typed size (custom
// shapes only), rotation, color.

describe('item properties and custom shapes', () => {
  const app = useApp()
  beforeEach(() => app.reset())

  /** Types into a properties field (replacing its text) and presses `finish`. */
  const setProp = async (field: string, text: string, finish = 'Enter') => {
    await app.page.click(`input[data-prop="${field}"]`)
    await app.page.keyboard.down('Control')
    await app.page.keyboard.press('a')
    await app.page.keyboard.up('Control')
    await app.page.keyboard.type(text)
    await app.page.keyboard.press(finish as 'Enter')
  }
  const prop = async (field: string) =>
    app.page.$eval(`[data-prop="${field}"]`, (el) =>
      el instanceof HTMLInputElement ? el.value : (el.textContent ?? ''),
    )
  /** The selected item's drawn fill. */
  const fill = async () =>
    app.page.evaluate(() => {
      const body = window.Konva.stages[0]!.findOne('.item-body') as unknown as {
        getChildren(): { fill?(): string }[]
      }
      return body.getChildren()[0]!.fill!()
    })

  it('custom rectangles and ovals are placed at a starting size, labelled with their shape', async () => {
    await app.key('2')
    await app.dropFromPanel('item:custom-rect', 100, 100)
    await app.tool('item:custom-oval')
    await app.click(200, 100)
    assert.deepEqual(await app.items(), ['Oval:200,100,30,30,0', 'Rectangle:100,100,36,24,0'])
    const drawn = await app.page.evaluate(() =>
      window.Konva.stages[0]!.find('.item-label')
        .filter((t) => t.isVisible())
        .map((t) => (t as unknown as { text(): string }).text())
        .sort(),
    )
    assert.deepEqual(drawn, ['Oval', 'Rectangle'])
    assert.match(
      await app.page.$eval('[data-item-properties]', (el) => el.textContent ?? ''),
      /^Oval/,
    )
  })

  it('a custom shape is sized, labelled and rotated by typing, one undo step each', async () => {
    await app.key('2')
    await app.dropFromPanel('item:custom-rect', 100, 100)
    assert.equal(await prop('width'), "3'")
    await setProp('width', "4' 6")
    await setProp('height', '30')
    await setProp('label', '1 Desk') // "1" is the room-mode key outside a field
    await setProp('rotation', '450')
    assert.deepEqual(await app.items(), ['1 Desk:100,100,54,30,90'])
    assert.equal(await app.currentMode(), 'furniture')
    assert.equal(await prop('width'), '4\' 6"')
    assert.equal(await prop('rotation'), '90°')
    await app.chord('Control+z')
    await app.chord('Control+z')
    assert.deepEqual(await app.items(), ['Rectangle:100,100,54,30,0'])
    assert.equal(await prop('label'), 'Rectangle') // the field follows undo
    await app.chord('Control+z')
    assert.deepEqual(await app.items(), ['Rectangle:100,100,54,24,0'])
  })

  it('a short label is drawn, whatever the shape or rotation', async () => {
    await app.key('2')
    await app.dropFromPanel('item:custom-rect', 100, 100)
    await app.dropFromPanel('item:custom-oval', 200, 100)
    for (const [x, rotation] of [
      [100, '90'],
      [200, '0'],
    ] as const) {
      await app.click(x, 100)
      await setProp('label', 'TV')
      await setProp('rotation', rotation)
    }
    const drawn = await app.page.evaluate(() =>
      window.Konva.stages[0]!.find('.item-label').map((t) =>
        (t as unknown as { text(): string }).text(),
      ),
    )
    assert.deepEqual(drawn, ['TV', 'TV'])
  })

  it('Escape and unreadable values put the field back without an edit', async () => {
    await app.key('2')
    await app.dropFromPanel('item:custom-oval', 100, 100)
    await setProp('width', '40', 'Escape')
    await setProp('height', 'big')
    await app.page.click('[data-item-properties]') // blur
    assert.deepEqual(await app.items(), ['Oval:100,100,30,30,0'])
    assert.equal(await prop('width'), '2\' 6"')
    assert.equal(await prop('height'), '2\' 6"')
    // The item is still there and selected: Escape in a field doesn't reach the editor.
    assert.match(await app.selectionLabel(), /1 selected/)
  })

  it('sizes follow the plan units', async () => {
    await app.key('2')
    await app.dropFromPanel('item:custom-rect', 100, 100)
    await app.page.click('button[title="Units"]')
    assert.equal(await prop('width'), '91 cm')
    await setProp('width', '254') // bare numbers are centimetres in metric plans
    await setProp('height', "2'")
    assert.deepEqual(await app.items(), ['Rectangle:100,100,100,24,0'])
    assert.equal(await prop('width'), '2.54 m')
  })

  it('catalog pieces show a fixed size and keep the rest editable', async () => {
    await app.key('2')
    await app.dropFromPanel('item:bed-queen', 100, 100)
    assert.equal(await app.page.$('input[data-prop="width"]'), null)
    assert.equal(await prop('width'), "5'")
    assert.equal(await prop('height'), '6\' 8"')
    await setProp('label', '  ')
    assert.deepEqual(await app.items(), ['item:100,100,60,80,0']) // an empty label removes it
    await setProp('label', 'Guest bed')
    assert.deepEqual(await app.items(), ['Guest bed:100,100,60,80,0'])
  })

  it('a color swatch fills the item; undo restores the default', async () => {
    await app.key('2')
    await app.dropFromPanel('item:coffee-table', 100, 100)
    const before = await fill()
    await app.page.click('[data-color="#bfdbfe"]')
    assert.equal(await fill(), '#bfdbfe')
    assert.equal(
      await app.page.$eval('[data-color="#bfdbfe"]', (b) => b.getAttribute('aria-checked')),
      'true',
    )
    await app.chord('Control+z')
    assert.equal(await fill(), before)
    assert.equal(
      await app.page.$eval('[data-color="default"]', (b) => b.getAttribute('aria-checked')),
      'true',
    )
  })

  it('the section only shows for a single item', async () => {
    await app.key('2')
    await app.dropFromPanel('item:dining-chair', 60, 60)
    await app.dropFromPanel('item:dining-chair', 120, 60)
    await app.click(60, 60)
    assert.ok(await app.page.$('[data-item-properties]'))
    await app.page.keyboard.down('Shift')
    await app.click(120, 60)
    await app.page.keyboard.up('Shift')
    assert.equal(await app.page.$('[data-item-properties]'), null)
  })
})
