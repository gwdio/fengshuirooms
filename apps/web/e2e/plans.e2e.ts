import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { useApp } from './harness.ts'

describe('plan list', () => {
  const app = useApp()
  beforeEach(() => app.reset())

  const undo = () => app.chord('Control+z')
  const name = () => app.page.$eval('[data-plan-name]', (b) => b.textContent?.trim() ?? '')
  /** Opens the plan list in the sidebar (if it isn't already). */
  const openMenu = async () => {
    if (!(await app.page.$('[data-plans-panel]'))) await app.page.click('[data-plan-list-toggle]')
    await app.page.waitForSelector('[data-plans-panel]')
  }
  const listed = async () => {
    await openMenu()
    return app.page.$$eval('[data-plan-row]', (rs) =>
      rs.map((r) => r.getAttribute('data-plan-row')),
    )
  }
  const switchTo = async (plan: string) => {
    await openMenu()
    await app.page.click(`[data-plan-row="${plan}"] [data-plan-open]`)
  }
  const closeMenu = async () => {
    await app.key('Escape')
    await app.page.waitForSelector('[data-palette="wall"]')
  }
  /** Creates a plan and names it; without a name, cancels the name prompt (no edit at all). */
  const newPlan = async (planName?: string) => {
    await openMenu()
    await app.page.click('xpath/.//button[text()="+ New plan"]')
    if (planName) return typeName(planName)
    await app.page.waitForSelector('[data-plan-name-input]')
    await app.key('Escape')
  }
  const typeName = async (planName: string) => {
    const input = await app.page.waitForSelector('[data-plan-name-input]')
    await input!.evaluate((el) => (el as HTMLInputElement).select())
    await app.page.keyboard.type(planName)
    await app.key('Enter')
  }
  const canUndo = () =>
    app.page.$eval('xpath/.//button[text()="Undo"]', (b) => !(b as HTMLButtonElement).disabled)

  it('renames the open plan by clicking its name, and keeps the name across a reload', async () => {
    assert.equal(await name(), 'Untitled plan')
    await app.page.click('[data-plan-name]')
    await typeName('Kitchen')
    assert.equal(await name(), 'Kitchen')
    await app.drawChain([24, 24], [96, 24]) // typing the name didn't trigger shortcuts
    await app.reload()
    assert.equal(await name(), 'Kitchen')
    assert.deepEqual(await listed(), ['Kitchen'])
  })

  it('creates plans and switches between them, each keeping its own walls', async () => {
    await app.drawChain([24, 24], [96, 24])
    await newPlan('Bedroom')
    assert.deepEqual(await app.walls(), [])
    await closeMenu()
    await app.drawChain([24, 48], [24, 120])
    assert.deepEqual(await listed(), ['Bedroom', 'Untitled plan'])
    await switchTo('Untitled plan')
    assert.deepEqual(await app.walls(), ['24,24,96,24'])
    await switchTo('Bedroom')
    assert.deepEqual(await app.walls(), ['24,48,24,120'])
    await app.reload()
    assert.equal(await name(), 'Bedroom')
  })

  it("switching away and back keeps the plan's undo history", async () => {
    await app.drawChain([24, 24], [96, 24], [96, 96])
    await newPlan() // just looking: no edit in the new plan
    assert.equal(await name(), 'Untitled plan 2')
    assert.equal(await canUndo(), false)
    await switchTo('Untitled plan')
    assert.equal(await canUndo(), true)
    await undo()
    assert.deepEqual(await app.walls(), ['24,24,96,24'])
    await undo()
    assert.deepEqual(await app.walls(), [])
  })

  it('each plan keeps its own undo history', async () => {
    await app.drawChain([24, 24], [96, 24])
    await newPlan('Other')
    assert.equal(await canUndo(), true) // naming it is an undoable edit
    await closeMenu()
    await app.drawChain([24, 48], [96, 48])
    await switchTo('Untitled plan')
    await undo()
    assert.deepEqual(await app.walls(), [])
    await switchTo('Other')
    await undo()
    assert.deepEqual(await app.walls(), [])
    await undo() // the rename
    assert.equal(await name(), 'Untitled plan 2')
  })

  it('switching back restores the view; a first visit frames the plan', async () => {
    await app.drawChain([24, 24], [96, 24])
    await app.chord('Control+=')
    const zoomed = await app.zoomLabel()
    await newPlan()
    assert.equal(await app.zoomLabel(), '100%') // empty plan: default view
    await switchTo('Untitled plan')
    assert.equal(await app.zoomLabel(), zoomed)
  })

  it('the plan name takes the same width whatever its length', async () => {
    const width = () =>
      app.page.$eval('[data-plan-header]', (el) => el.getBoundingClientRect().width)
    const before = await width()
    await app.page.click('[data-plan-name]')
    await typeName('A very long plan name that would push the toolbar around')
    assert.equal(await width(), before)
    await app.page.click('[data-plan-name]')
    await typeName('X')
    assert.equal(await width(), before)
  })

  it('deleting the open plan opens the next one and removes it from storage', async () => {
    await app.drawChain([24, 24], [96, 24])
    await newPlan('Doomed')
    await closeMenu()
    await app.drawChain([24, 48], [96, 48])
    const doomedId = (await app.storage('activeDocId'))!
    app.page.once('dialog', (d) => void d.accept())
    await openMenu()
    await app.page.click('[data-plan-row="Doomed"] button[title^="Delete"]')
    await app.page.waitForFunction(() => !document.querySelector('[data-plan-row="Doomed"]'))
    assert.equal(await name(), 'Untitled plan')
    assert.deepEqual(await app.walls(), ['24,24,96,24'])
    assert.deepEqual(await listed(), ['Untitled plan'])
    assert.equal(await app.storage(`doc:${doomedId}`), null)
  })
})
