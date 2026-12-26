// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import type { TilesetRequest } from '../tilesets'
import { HERO_ID } from './harness/fixtures'
import { makePng } from './harness/canvasStub'
import { makeFrame, openEdit, openImport, save } from './harness/spriteDialog'

const CREATE = 'POST /api/projects/1/tilesets'
const UPDATE = `PUT /api/tilesets/${HERO_ID}`
const SHEET = makePng('sheet.png')
const SHEET_DATA_URL = `data:image/png;base64,${btoa('content of sheet.png')}`

describe('importing a sprite', () => {
  it('goes through all steps and creates the sprite', async () => {
    const { api, editor, dialog } = await openImport()
    expect(dialog.fieldValue('Project')).toBe('Adventure')
    expect(dialog.isEnabled('Next')).toBe(false)
    expect(dialog.blocker()).toBe('Enter a sprite name.')
    await editor.typeInto('Sprite name', 'Knight')
    expect(dialog.isEnabled('Next')).toBe(false)
    expect(dialog.blocker()).toBe('Choose a PNG.')
    await dialog.chooseFile(SHEET)
    expect(dialog.blocker()).toBeNull()
    expect(editor.hasText('sheet.png')).toBe(true)
    expect(editor.hasText('Sheet: 64×32px')).toBe(true)
    expect(editor.hasText('Cells: 4×2 = 8')).toBe(true)
    await editor.clickButton('Next')

    expect(dialog.states()).toEqual(['idle'])
    expect(dialog.isEnabled('Next')).toBe(false)
    await dialog.clickSheet([16, 0])
    await editor.clickButton('Next')

    expect(['Cell size', 'Grid', 'States', 'Total frames'].map(editor.property)).toEqual(['16 × 16 px', '4 × 2', '1', '1'])
    await editor.clickButton('Save')
    await editor.wait(1000)

    expect(api.requests(CREATE)).toEqual([{
      name: 'Knight',
      imageUrl: SHEET_DATA_URL,
      assetType: 'character',
      tileWidth: 16,
      tileHeight: 16,
      columns: 4,
      rows: 2,
      margin: 0,
      spacing: 0,
      metadata: {
        kind: 'sprite',
        states: [{ id: expect.any(String), name: 'idle', tag: 'idle', frames: [makeFrame(16, 0)] }],
        blockedColors: [],
        baseFrameWidth: 16,
        baseFrameHeight: 16,
      },
    }])
    expect(editor.openDialogs()).toEqual([])
  })

  it('counts only complete cells for the chosen frame size', async () => {
    const { api, editor, dialog } = await openImport({ sizes: { 'blob:sheet.png': { width: 100, height: 40 } } })
    await editor.typeInto('Sprite name', 'Knight')
    await dialog.chooseFile(SHEET)
    await editor.typeInto('Frame width', '32')
    await editor.typeInto('Frame height', '24')
    expect(editor.hasText('Cells: 3×1 = 3')).toBe(true)
    await editor.clickButton('Next')
    await dialog.clickSheet([0, 0])
    expect(dialog.frames()).toEqual(['0,0 32x24'])
    await save({ editor })

    expect(api.requests(CREATE)[0]).toMatchObject({ tileWidth: 32, tileHeight: 24, columns: 3, rows: 1 })
  })

  it('needs a name that is not blank', async () => {
    const { editor, dialog } = await openImport()
    await dialog.chooseFile(SHEET)
    await editor.typeInto('Sprite name', '  ')
    expect(dialog.isEnabled('Next')).toBe(false)
  })

  it('keeps everything when going back', async () => {
    const { editor, dialog } = await openImport()
    await editor.typeInto('Sprite name', 'Knight')
    await dialog.chooseFile(SHEET)
    await editor.clickButton('Next')
    await dialog.clickSheet([16, 0])
    await editor.clickButton('Next')
    await editor.clickButton('Back')
    await editor.clickButton('Back')
    expect(dialog.fieldValue('Sprite name')).toBe('Knight')
    expect(editor.hasText('sheet.png')).toBe(true)
    await editor.clickButton('Next')

    expect(dialog.frames()).toEqual(['16,0 16x16'])
  })

  it('stays open when saving fails and can be saved again', async () => {
    const { api, editor, dialog } = await openImport()
    api.when(CREATE, { status: 500 })
    await editor.typeInto('Sprite name', 'Knight')
    await dialog.chooseFile(SHEET)
    await editor.clickButton('Next')
    await dialog.clickSheet([0, 0])
    await save({ editor })
    expect(dialog.error()).toBe('Failed to save sprite. Check your connection and try again.')

    api.when(CREATE, {})
    await editor.clickButton('Save')
    await editor.wait(1000)
    expect(api.requests(CREATE)).toHaveLength(2)
    expect(editor.openDialogs()).toEqual([])
  })

  it('shows why the server rejected the sprite', async () => {
    const { api, editor, dialog } = await openImport()
    api.when(CREATE, { status: 400, body: { message: 'Tileset name is not allowed.' } })
    await editor.typeInto('Sprite name', 'Knight')
    await dialog.chooseFile(SHEET)
    await editor.clickButton('Next')
    await dialog.clickSheet([0, 0])
    await save({ editor })
    expect(dialog.error()).toBe('Failed to save sprite. Tileset name is not allowed.')
  })

  it('reports the limit of each field', async () => {
    const { editor, dialog } = await openImport()
    await editor.typeInto('Sprite name', 'Knight')
    await dialog.chooseFile(SHEET)
    for (const [label, allowed, rejected, message] of [
      ['Sprite name', 'x'.repeat(120), 'x'.repeat(121), 'At most 120 characters, now 121.'],
      ['Frame width', '256', '257', 'At most 256 px.'],
      ['Frame height', '256', '257', 'At most 256 px.'],
    ]) {
      await editor.typeInto(label, rejected)
      expect(editor.hasText(message)).toBe(true)
      expect(dialog.isEnabled('Next')).toBe(false)

      await editor.typeInto(label, allowed)
      expect(editor.hasText(message)).toBe(false)
      expect(dialog.isEnabled('Next')).toBe(true)
    }
  })

  it('rejects a file that is too large', async () => {
    const { editor, dialog } = await openImport()
    await editor.typeInto('Sprite name', 'Knight')
    const file = makePng('sheet.png')
    Object.defineProperty(file, 'size', { value: 7_499_983 })
    await dialog.chooseFile(file)
    expect(dialog.isEnabled('Next')).toBe(false)
    expect(dialog.error()).toBe('The image is too large. At most 7.5 MB are allowed.')
  })

  it('is empty again after it was closed', async () => {
    const { editor, dialog } = await openImport()
    await editor.typeInto('Sprite name', 'Knight')
    await editor.typeInto('Frame width', '32')
    await dialog.chooseFile(SHEET)
    await editor.clickButton('Next')
    await dialog.clickSheet([0, 0])
    await editor.clickButton('Cancel')
    await editor.clickButton('Discard')
    await editor.wait(500)
    await dialog.openImport()

    expect(['Sprite name', 'Frame width', 'Frame height'].map(dialog.fieldValue)).toEqual(['', '16', '16'])
    expect(editor.hasText('Choose PNG')).toBe(true)
    await editor.typeInto('Sprite name', 'Knight')
    await dialog.chooseFile(SHEET)
    await editor.clickButton('Next')
    expect(dialog.states()).toEqual(['idle'])
  })

  it('rejects a damaged image until a valid one is chosen', async () => {
    const { api, editor, dialog } = await openImport({ damaged: ['blob:damaged.png'] })
    await editor.typeInto('Sprite name', 'Knight')
    await dialog.chooseFile(makePng('damaged.png'))
    expect(dialog.error()).toBe('Failed to load image. Make sure it is a valid PNG.')
    expect(editor.hasText('Choose PNG')).toBe(true)
    expect(dialog.isEnabled('Next')).toBe(false)

    await dialog.chooseFile(SHEET)
    expect(dialog.error()).toBeNull()
    expect(editor.hasText('Sheet: 64×32px')).toBe(true)
    await editor.clickButton('Next')
    await dialog.clickSheet([0, 0])
    await save({ editor })
    expect(api.requests<TilesetRequest>(CREATE)[0].imageUrl).toBe(SHEET_DATA_URL)
  })

  it('keeps the chosen file when a damaged one is chosen after it', async () => {
    const { editor, dialog } = await openImport({ damaged: ['blob:damaged.png'] })
    await dialog.chooseFile(SHEET)
    await dialog.chooseFile(makePng('damaged.png'))
    expect(dialog.error()).toBe('Failed to load image. Make sure it is a valid PNG.')
    expect(editor.hasText('sheet.png')).toBe(true)
    expect(editor.hasText('Sheet: 64×32px')).toBe(true)
  })

  it('cannot continue while an image is loading, and uses only the latest file', async () => {
    const { canvas, editor, dialog } = await openImport({ sizes: { 'blob:slow.png': { width: 32, height: 32 } } })
    canvas.hold('blob:slow.png')
    await editor.typeInto('Sprite name', 'Knight')
    await dialog.chooseFile(makePng('slow.png'))
    expect(dialog.isEnabled('Loading…')).toBe(false)

    await dialog.chooseFile(SHEET)
    canvas.release('blob:slow.png')
    await editor.wait(50)
    expect(editor.hasText('sheet.png')).toBe(true)
    expect(editor.hasText('Sheet: 64×32px')).toBe(true)
    expect(dialog.isEnabled('Next')).toBe(true)
  })

  // The rules are tested in `useNumberField.test.ts`.
  it('can clear and retype the frame size, which is at least 1', async () => {
    const { editor, dialog } = await openImport()
    for (const label of ['Frame width', 'Frame height']) {
      await editor.typeInto(label, '')
      expect(dialog.fieldValue(label)).toBe('')
      await editor.typeInto(label, '32')
      await dialog.leaveField(label)
      expect(dialog.fieldValue(label)).toBe('32')
      await editor.typeInto(label, '0')
      await dialog.leaveField(label)
      expect(dialog.fieldValue(label)).toBe('1')
    }
  })
})

describe('closing the dialog', () => {
  const WAYS = ['a click beside it', 'Escape', '"Cancel"', 'the close button'] as const

  async function close(way: typeof WAYS[number], { editor, dialog }: Pick<Awaited<ReturnType<typeof openEdit>>, 'editor' | 'dialog'>) {
    if (way === 'a click beside it') await dialog.clickBeside()
    else if (way === 'Escape') await dialog.pressEscape()
    else await editor.clickButton(way === '"Cancel"' ? 'Cancel' : 'Close')
    await editor.wait(500)
  }

  it.each(WAYS)('closes at once without changes: %s', async (way) => {
    const app = await openEdit()
    await close(way, app)
    expect(app.editor.openDialogs()).toEqual([])
  })

  it.each(WAYS)('asks before discarding changes: %s', async (way) => {
    const app = await openEdit()
    const { api, editor, dialog } = app
    await dialog.clickSheet([48, 16])
    await close(way, app)
    expect(editor.hasText('Discard changes?')).toBe(true)
    await editor.clickButton('Keep editing')
    await editor.wait(500)
    expect(editor.hasText('Discard changes?')).toBe(false)
    expect(dialog.states()).toEqual(['idle', 'walk_down'])
    expect(dialog.frames()).toHaveLength(4)

    await close(way, app)
    await editor.clickButton('Discard')
    await editor.wait(500)
    expect(editor.openDialogs()).toEqual([])
    expect(api.requests(UPDATE)).toEqual([])
    await dialog.openEdit('Hero')
    expect(dialog.states()).toEqual(['idle', 'walk_down'])
    expect(dialog.frames()).toHaveLength(3)
  })

  it('does not ask when a change was taken back', async () => {
    const app = await openEdit()
    await app.dialog.clickSheet([48, 16])
    await app.dialog.clickSheet([48, 16])
    await close('Escape', app)
    expect(app.editor.openDialogs()).toEqual([])
  })

  it('asks during an import, also when only a file was chosen', async () => {
    const app = await openImport()
    await close('Escape', app)
    expect(app.editor.openDialogs()).toEqual([])

    await app.dialog.openImport()
    await app.dialog.chooseFile(SHEET)
    await close('Escape', app)
    expect(app.editor.hasText('Discard changes?')).toBe(true)
  })

  it('stays open during a save, so the response cannot close another dialog', async () => {
    const app = await openEdit()
    const { api, editor, dialog } = app
    api.when(UPDATE, { delay: 3000 })
    await editor.clickButton('Next')
    await editor.clickButton('Save')
    await editor.wait(50)
    expect(['Cancel', 'Back'].map(dialog.isEnabled)).toEqual([false, false])
    for (const way of ['a click beside it', 'Escape', 'the close button'] as const) await close(way, app)
    expect(editor.openDialogs()).toHaveLength(1)
    expect(editor.hasText('Discard changes?')).toBe(false)

    await editor.wait(3500)
    expect(editor.openDialogs()).toEqual([])
    await dialog.openEdit('Villain')
    expect(dialog.frames()).toEqual(['48,0 16x16'])
  })
})
