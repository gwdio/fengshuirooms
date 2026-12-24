import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { useApp } from './harness.ts'

describe('undo / redo', () => {
  const app = useApp()
  beforeEach(() => app.reset())

  const undo = () => app.chord('Control+z')
  const redo = () => app.chord('Control+Shift+z')

  it('undoes and redoes wall edits step by step', async () => {
    await app.drawChain([24, 24], [96, 24], [96, 96])
    await undo()
    assert.deepEqual(await app.walls(), ['24,24,96,24'])
    await undo()
    assert.deepEqual(await app.walls(), [])
    await redo()
    assert.deepEqual(await app.walls(), ['24,24,96,24'])
    await app.chord('Control+y')
    assert.deepEqual(await app.walls(), ['24,24,96,24', '96,24,96,96'])
  })

  it('undoes a drag as one step, restoring merged and split walls exactly', async () => {
    await app.drawChain([12, 96], [96, 96])
    await app.drawChain([72, 120], [144, 120])
    await app.key('v')
    await app.drag(108, 120, 108, 96) // merges into one wall
    assert.deepEqual(await app.walls(), ['12,96,144,96'])
    await undo()
    assert.deepEqual(await app.walls(), ['12,96,96,96', '72,120,144,120'])
    await app.assertHandlesOnCorners()
    await redo()
    assert.deepEqual(await app.walls(), ['12,96,144,96'])
  })

  it('a new edit clears redo', async () => {
    await app.drawChain([24, 24], [96, 24])
    await undo()
    await app.drawChain([24, 48], [96, 48])
    await redo()
    assert.deepEqual(await app.walls(), ['24,48,96,48'])
  })

  it('toolbar buttons reflect what can be undone and do the same thing', async () => {
    const disabled = (name: string) =>
      app.page.$eval(`button[title*="${name}"]`, (b) => (b as HTMLButtonElement).disabled)
    assert.equal(await disabled('Nothing to undo'), true)
    await app.drawChain([24, 24], [96, 24])
    await app.page.click('button[title^="Undo Add wall"]')
    assert.deepEqual(await app.walls(), [])
    await app.page.click('button[title^="Redo Add wall"]')
    assert.deepEqual(await app.walls(), ['24,24,96,24'])
  })

  it('undo mid-chain ends the chain instead of drawing from a removed corner', async () => {
    await app.tool('wall')
    await app.click(24, 24)
    await app.click(96, 24)
    await undo()
    await app.click(96, 96) // starts a new chain: no wall
    assert.deepEqual(await app.walls(), [])
  })

  it('undo and redo carry on after a reload', async () => {
    await app.drawChain([24, 24], [96, 24], [96, 96])
    await undo()
    await app.reload()
    assert.deepEqual(await app.walls(), ['24,24,96,24'])
    await redo()
    assert.deepEqual(await app.walls(), ['24,24,96,24', '96,24,96,96'])
    await undo()
    await undo()
    assert.deepEqual(await app.walls(), [])
  })

  it('history saved with a plan is dropped if the plan changed elsewhere since', async () => {
    await app.drawChain([24, 24], [96, 24])
    await app.reload() // saves the plan and its session state
    const id = (await app.storage('activeDocId'))!
    const snap = JSON.parse((await app.storage(`doc:${id}`))!)
    // As if another tab renamed it (this plan has no stored meta yet; a missing one reads as defaults).
    snap.collections.meta.entities = [
      { id: 'plan', name: 'Renamed elsewhere', units: 'imperial', createdAt: 1 },
    ]
    await app.setStorage(`doc:${id}`, JSON.stringify(snap))
    await app.page.evaluate(() => {
      // Don't let this page save over the edit on its way out.
      for (const type of ['pagehide', 'visibilitychange']) {
        window.addEventListener(type, (e) => e.stopImmediatePropagation(), { capture: true })
      }
    })
    await app.reload()
    assert.equal(await app.page.$eval('button[title="Nothing to undo"]', () => true), true)
    await undo()
    assert.deepEqual(await app.walls(), ['24,24,96,24']) // untouched by the edit, still not undone
  })

  // Tabs don't merge yet (known limitation): a tab that saves writes its whole copy of the plan.
  it('a second tab: an idle tab leaves its save alone, and on reload gets its plan and history', async () => {
    await app.drawChain([24, 24], [96, 24])
    await app.reload() // tab A: plan and session saved

    const tabB = await app.page.browser().newPage()
    await tabB.setViewport({ width: 1400, height: 900 })
    await tabB.goto(app.page.url(), { waitUntil: 'load' })
    await tabB.waitForFunction(() => window.Konva?.stages[0]?.width() > 0)
    await tabB.click('[data-palette="wall"]')
    for (const [x, y] of [
      [24, 96],
      [96, 96],
    ] as const) {
      await tabB.mouse.click(...app.canvasPx(x * 4, y * 4))
    }
    await tabB.keyboard.press('Enter')
    await tabB.close({ runBeforeUnload: true }) // saves on the way out

    await app.reload() // tab A made no edits, so it doesn't save over tab B
    assert.deepEqual(await app.walls(), ['24,24,96,24', '24,96,96,96'])
    // The history that matches the stored plan is tab B's (which started from tab A's).
    await undo()
    assert.deepEqual(await app.walls(), ['24,24,96,24'])
    await undo()
    assert.deepEqual(await app.walls(), [])
  })
})
