import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { useApp } from './harness.ts'

// Room / furniture modes and placed furniture: placing, moving, rotating, resizing, deleting,
// duplicating, and what each mode locks.

describe('modes and furniture', () => {
  const app = useApp()
  beforeEach(() => app.reset())

  /** Page coordinates of one of the item transformer's handles ('rotater', 'middle-right', …). */
  const anchor = async (name: string) =>
    app.page.evaluate((n) => {
      const stage = window.Konva.stages[0]!
      const node = stage.findOne(`.${n}`)!
      const box = node.getClientRect()
      const r = stage.container().getBoundingClientRect()
      return { x: r.x + box.x + box.width / 2, y: r.y + box.y + box.height / 2 }
    }, name)

  const dragPage = async (from: { x: number; y: number }, to: { x: number; y: number }) => {
    await app.page.mouse.move(from.x, from.y)
    await app.page.mouse.down()
    await app.page.mouse.move(to.x, to.y, { steps: 10 })
    await app.page.mouse.up()
  }

  /** "label:x,y,w,h,rot" → numbers. */
  const geometry = (item: string) =>
    item
      .slice(item.indexOf(':') + 1)
      .split(',')
      .map(Number)

  it('an empty plan opens in room mode; 1 / 2 and the header switch change mode', async () => {
    assert.equal(await app.currentMode(), 'room')
    assert.ok(await app.page.$('[data-palette="wall"]'))
    await app.key('2')
    assert.equal(await app.currentMode(), 'furniture')
    assert.equal(await app.page.$('[data-palette="wall"]'), null)
    assert.ok(await app.page.$('[data-palette="item:bed-queen"]'))
    await app.key('1')
    assert.equal(await app.currentMode(), 'room')
    await app.mode('furniture')
    assert.equal(await app.currentMode(), 'furniture')
  })

  it('switching mode returns to Select and clears the selection', async () => {
    await app.drawChain([24, 24], [96, 24])
    await app.key('v')
    await app.click(60, 24)
    assert.match(await app.selectionLabel(), /1 selected/)
    await app.tool('wall')
    await app.key('2')
    assert.match(await app.pressed(), /^Select/)
    assert.match(await app.selectionLabel(), /Nothing selected/)
  })

  it('P and Up/Down use the current mode’s elements', async () => {
    await app.key('2')
    await app.key('p')
    assert.match(await app.pressed(), /Place · Queen bed/)
    await app.key('ArrowDown')
    assert.match(await app.pressed(), /Place · Nightstand/)
    await app.key('1')
    await app.key('p')
    assert.match(await app.pressed(), /Place · Wall/)
    await app.key('2')
    await app.key('p')
    assert.match(await app.pressed(), /Place · Nightstand/) // remembered per mode
  })

  it('dragging a catalog item in drops it, selected, at its default size', async () => {
    await app.key('2')
    await app.dropFromPanel('item:bed-queen', 100, 100)
    assert.deepEqual(await app.items(), ['Queen bed:100,100,60,80,0'])
    assert.match(await app.selectionLabel(), /1 selected/)
    assert.match(await app.pressed(), /^Select/)
  })

  it('click-to-place puts one down, selects it, and returns to Select', async () => {
    await app.key('2')
    await app.tool('item:armchair')
    await app.click(50, 60)
    assert.deepEqual(await app.items(), ['Armchair:50,60,32,34,0'])
    assert.match(await app.selectionLabel(), /1 selected/)
    assert.match(await app.pressed(), /^Select/)
    await app.tool('item:armchair')
    await app.key('Escape')
    assert.match(await app.pressed(), /^Select/)
    assert.equal((await app.items()).length, 1)
  })

  it('dragging moves an item in one undo step', async () => {
    await app.key('2')
    await app.dropFromPanel('item:coffee-table', 100, 100)
    await app.drag(100, 100, 140, 120)
    assert.deepEqual(await app.items(), ['Coffee table:140,120,48,24,0'])
    await app.chord('Control+z')
    assert.deepEqual(await app.items(), ['Coffee table:100,100,48,24,0'])
  })

  it('shift-click adds to the selection and dragging moves every selected item', async () => {
    await app.key('2')
    await app.dropFromPanel('item:nightstand', 60, 60)
    await app.dropFromPanel('item:nightstand', 120, 60)
    await app.click(60, 60)
    await app.page.keyboard.down('Shift')
    await app.click(120, 60)
    await app.page.keyboard.up('Shift')
    assert.match(await app.selectionLabel(), /2 selected/)
    await app.drag(60, 60, 60, 100)
    assert.deepEqual(await app.items(), ['Nightstand:120,100,20,16,0', 'Nightstand:60,100,20,16,0'])
  })

  it('rotating snaps to 15°; holding Shift rotates freely', async () => {
    await app.key('2')
    await app.dropFromPanel('item:coffee-table', 100, 100)
    const center = { x: (await anchor('rotater')).x, y: 0 }
    const centerY =
      (await app.page.evaluate(() => {
        const r = window.Konva.stages[0]!.container().getBoundingClientRect()
        return r.y
      })) +
      100 * 4
    // Pointer right of the centre and a little below: about 99.5° clockwise.
    await dragPage(await anchor('rotater'), { x: center.x + 120, y: centerY + 20 })
    assert.equal(geometry((await app.items())[0]!)[4], 105)
    await app.chord('Control+z')
    await app.page.keyboard.down('Shift')
    await dragPage(await anchor('rotater'), { x: center.x + 120, y: centerY + 20 })
    await app.page.keyboard.up('Shift')
    const free = geometry((await app.items())[0]!)[4]!
    assert.ok(Math.abs(free - 99.46) < 1, `free rotation ${free}`)
    // Rotating keeps the item where it was.
    assert.deepEqual(geometry((await app.items())[0]!).slice(0, 4), [100, 100, 48, 24])
  })

  it('labels stay horizontal if they fit, else run along the item, never upside down', async () => {
    await app.key('2')
    /** On-screen angles of every item label, in degrees (normalized to (-180, 180]). */
    const labelAngles = () =>
      app.page.evaluate(() =>
        window.Konva.stages[0]!.find('.item-label').map((t) => {
          const a = ((Math.round(t.getAbsoluteRotation()) % 360) + 360) % 360
          return a > 180 ? a - 360 : a
        }),
      )
    /** Rotates the selected item by dragging its handle to a point `dx`, `dy` px from (cx, cy) in. */
    const rotateTo = async (cx: number, cy: number, dx: number, dy: number) => {
      const [x, y] = app.canvasPx(cx * 4 + dx, cy * 4 + dy)
      await dragPage(await anchor('rotater'), { x, y })
    }

    // Plenty of room: horizontal whichever way the table is turned.
    await app.dropFromPanel('item:coffee-table', 100, 100)
    await rotateTo(100, 100, 120, 0) // 90°
    assert.equal(geometry((await app.items())[0]!)[4], 90)
    assert.deepEqual(await labelAngles(), [0])
    await app.key('Delete')

    // A bookshelf on end is too narrow for horizontal text: the label runs along it, reading
    // bottom to top (-90°) whether the shelf is turned 90° or 270°.
    await app.dropFromPanel('item:bookshelf', 100, 100)
    assert.deepEqual(await labelAngles(), [0])
    await rotateTo(100, 100, 120, 0)
    assert.equal(geometry((await app.items())[0]!)[4], 90)
    assert.deepEqual(await labelAngles(), [-90])
    await rotateTo(100, 100, -120, 0)
    assert.equal(geometry((await app.items())[0]!)[4], 270)
    assert.deepEqual(await labelAngles(), [-90])
  })

  it('dragging a side handle resizes, keeping the opposite side put', async () => {
    await app.key('2')
    await app.dropFromPanel('item:coffee-table', 100, 100)
    const from = await anchor('middle-right')
    await dragPage(from, { x: from.x + 40, y: from.y }) // 10″ wider
    const [x, y, w, h, r] = geometry((await app.items())[0]!)
    assert.ok(Math.abs(w! - 58) < 0.1, `width ${w}`)
    assert.ok(Math.abs(x! - 105) < 0.1, `x ${x}`)
    assert.deepEqual([y, h, r], [100, 24, 0])
    await app.chord('Control+z')
    assert.deepEqual(await app.items(), ['Coffee table:100,100,48,24,0'])
  })

  it('Delete and dragging off the canvas remove items', async () => {
    await app.key('2')
    await app.dropFromPanel('item:desk', 60, 60)
    await app.dropFromPanel('item:desk', 160, 60)
    await app.key('Delete')
    assert.deepEqual(await app.items(), ['Desk:60,60,48,24,0'])
    await app.dragOut(60, 60)
    assert.deepEqual(await app.items(), [])
    await app.chord('Control+z')
    assert.deepEqual(await app.items(), ['Desk:60,60,48,24,0'])
  })

  it('Ctrl+D duplicates the selection, offset, and selects the copy', async () => {
    await app.key('2')
    await app.dropFromPanel('item:armchair', 60, 60)
    await app.chord('Control+d')
    assert.deepEqual(await app.items(), ['Armchair:60,60,32,34,0', 'Armchair:72,72,32,34,0'])
    await app.drag(72, 72, 72, 112)
    assert.deepEqual(await app.items(), ['Armchair:60,60,32,34,0', 'Armchair:72,112,32,34,0'])
    await app.chord('Control+z')
    await app.chord('Control+z')
    assert.deepEqual(await app.items(), ['Armchair:60,60,32,34,0'])
  })

  it('furniture mode locks the walls', async () => {
    await app.drawChain([24, 24], [96, 24], [96, 96])
    await app.key('2')
    await app.click(60, 24)
    assert.match(await app.selectionLabel(), /Nothing selected/)
    await app.drag(60, 24, 60, 50)
    await app.drag(96, 24, 120, 24) // a corner
    assert.deepEqual(await app.walls(), ['24,24,96,24', '96,24,96,96'])
    assert.equal(
      await app.page.evaluate(() => window.Konva.stages[0]!.findOne('.handles')),
      undefined,
    )
  })

  it('room mode locks the furniture', async () => {
    await app.key('2')
    await app.dropFromPanel('item:coffee-table', 100, 100)
    await app.key('1')
    await app.click(100, 100)
    assert.match(await app.selectionLabel(), /Nothing selected/)
    await app.drag(100, 100, 140, 140)
    assert.deepEqual(await app.items(), ['Coffee table:100,100,48,24,0'])
    // …and walls can be drawn straight across it.
    await app.drawChain([48, 96], [144, 96])
    assert.deepEqual(await app.walls(), ['48,96,144,96'])
  })

  it('items and the mode survive a reload', async () => {
    await app.key('2')
    await app.dropFromPanel('item:rug-5x8', 100, 100)
    await app.reload()
    assert.deepEqual(await app.items(), ["Rug 5' × 8':100,100,96,60,0"])
    assert.equal(await app.currentMode(), 'furniture')
  })

  it('a plan with walls opened for the first time in this browser opens in furniture mode', async () => {
    await app.drawChain([24, 24], [96, 24])
    await app.page.waitForFunction(() =>
      Object.keys(localStorage).some(
        (k) => k.startsWith('space-planner:doc:') && localStorage.getItem(k)!.includes('"walls"'),
      ),
    )
    await app.page.evaluate(() => {
      for (const type of ['pagehide', 'visibilitychange']) {
        window.addEventListener(type, (e) => e.stopImmediatePropagation(), { capture: true })
      }
      for (const k of Object.keys(localStorage)) {
        if (k.startsWith('space-planner:session:')) localStorage.removeItem(k)
      }
    })
    await app.reload()
    assert.equal(await app.currentMode(), 'furniture')
  })
})
