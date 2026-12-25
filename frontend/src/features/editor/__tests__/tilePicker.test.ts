// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makePng } from './harness/canvasStub'
import { openTile } from './harness/tilesetDialog'

describe('picking a frame or a state sprite', () => {
  const HINT = 'Cancel (Esc)'
  const STATES = { isStateful: true, stateDefs: [
    { id: 'closed', name: 'Closed', sprite: { tileIndex: 3, x: 0, y: 0 }, collision: 'solid' },
    { id: 'open', name: 'Open', sprite: { tileIndex: 0, x: 0, y: 0 }, collision: 'passable' },
  ] }

  async function startPicker(kind: 'frame' | 'state', objectsWidth?: number) {
    const app = await openTile({ group: 'Objects', tab: kind === 'frame' ? 'Animation' : 'States', states: STATES, objectsWidth })
    const toggle = () => (kind === 'frame' ? app.dialog.click(app.dialog.hasText(HINT) ? 'Cancel adding a frame' : 'Add frame') : app.dialog.pickStateSprite(2))
    await toggle()
    expect(app.dialog.hasText(HINT)).toBe(true)
    return { ...app, toggle }
  }

  async function expectNormalClick({ changes, dialog }: Awaited<ReturnType<typeof startPicker>>, before = 0) {
    expect(dialog.hasText(HINT)).toBe(false)
    await dialog.clickSource([16, 0])
    expect(dialog.selectedRegions()).toEqual(['16,0 16x16'])
    expect(changes()).toHaveLength(before)
  }

  describe.each(['frame', 'state'] as const)('%s', (kind) => {
    it('stays active when another group is shown, and still belongs to the same tile', async () => {
      const app = await startPicker(kind)
      await app.dialog.selectGroup('Ground')
      expect(app.dialog.hasText(HINT)).toBe(true)
      expect(app.dialog.selectedTab()).toBe(kind === 'frame' ? 'Animation' : 'States')
      await app.toggle()
      expect(app.dialog.selectedGroup()).toBe('Objects')
      expect(app.dialog.selectedTab()).toBe(kind === 'frame' ? 'Animation' : 'States')
      await expectNormalClick(app)
    })

    it('explains the next click in the header, so that nothing moves in the panels', async () => {
      const app = await startPicker(kind)
      const status = document.querySelector('[role="dialog"] .MuiDialogTitle-root [role="status"]')!
      const purpose = kind === 'frame' ? 'to add it as a frame.' : 'to use it for the state.'
      expect(status.textContent).toBe(`Click the image or a tile of any group ${purpose}${HINT}`)
      await app.dialog.click(HINT)
      expect(status.isConnected).toBe(true)
      expect(status.textContent).toBe('')
      await expectNormalClick(app)
    })

    it('uses the tile of the grid below the pointer', async () => {
      const app = await startPicker(kind)
      await app.dialog.clickSource([20, 20])
      expect(kind === 'frame' ? app.dialog.frames()[1] : app.dialog.states()[1]).toContain('16,16')
    })

    it('ends when another tab is opened', async () => {
      const app = await startPicker(kind)
      await app.dialog.openTab('Pixels')
      await expectNormalClick(app)
    })

    it('is cancelled with a second click on the button', async () => {
      const app = await startPicker(kind)
      await app.toggle()
      await expectNormalClick(app)
    })
  })

  // `useTilePicker` treats both kinds alike here.
  it('ignores a click on an empty cell', async () => {
    const app = await startPicker('frame', 2)
    await app.dialog.selectTile([1, 0])
    expect(app.dialog.hasText(HINT)).toBe(true)
    expect(app.changes()).toEqual([])
  })

  it('ends with a click on the group of the tile, which shows its settings', async () => {
    const app = await startPicker('frame')
    await app.dialog.selectGroup('Ground')
    await app.dialog.click('Back to the group')
    expect(app.dialog.selectedGroup()).toBe('Objects')
    expect([app.dialog.value('Name'), app.dialog.tabs()]).toEqual(['Objects', []])
    await expectNormalClick(app)
  })

  it('ends when its tile is removed', async () => {
    const app = await startPicker('frame')
    await app.dialog.removeTile([0, 0])
    await expectNormalClick(app, 1)
  })

  it('ends when another tileset is chosen', async () => {
    const app = await startPicker('frame')
    await app.dialog.selectTileset('Cave')
    await expectNormalClick(app)
  })

  it('ends when another image is chosen', async () => {
    const app = await startPicker('frame')
    await app.dialog.chooseFile(makePng('other.png'))
    await expectNormalClick(app)
  })

  it('ends when the dialog is closed', async () => {
    const app = await startPicker('frame')
    await app.dialog.close()
    await app.dialog.openImport('Outdoor')
    await app.dialog.chooseFile(makePng('tiles.png'))
    await expectNormalClick(app)
  })

  it('is cancelled with Escape, which does not close the dialog', async () => {
    const closeHint = () => document.querySelector('[role="dialog"] button[aria-label="Close"]')!.getAttribute('title')
    const app = await startPicker('frame')
    expect(closeHint()).toBe('Close')
    await app.dialog.pressEscape()
    expect(closeHint()).toBe('Close (Esc)')
    expect(app.editor.openDialogs()).toEqual(['Import tiles'])
    await expectNormalClick(app)
    await app.dialog.pressEscape()
    await app.editor.wait(1000)
    expect(app.editor.openDialogs()).toEqual([])
  })
})
