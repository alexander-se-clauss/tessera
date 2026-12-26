// @vitest-environment happy-dom
import { act } from 'react'
import { editorApi } from '../api/editorApi'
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
  it('imports directly from the workspace with the PNG name and a fixed grid', async () => {
    const { api, editor, dialog } = await openImport()
    expect(dialog.isEnabled('Save')).toBe(false)
    expect(editor.hasText('Next')).toBe(false)
    expect(dialog.states()).toEqual(['idle'])
    await dialog.chooseFile(SHEET)
    expect(editor.hasText('sheet.png')).toBe(true)
    expect(dialog.states()).toEqual(['idle'])
    expect(dialog.blocker()).toBe('idle: No frames')
    expect(dialog.isEnabled('Save')).toBe(false)
    await dialog.clickSheet([16, 0])
    expect(dialog.isEnabled('Save')).toBe(true)
    await editor.clickButton('Save')
    await editor.wait(1000)

    expect(api.requests(CREATE)).toEqual([{
      name: 'sheet',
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

  it('counts only complete cells for the fixed frame size', async () => {
    const { api, editor, dialog } = await openImport({ sizes: { 'blob:sheet.png': { width: 100, height: 40 } } })
    await dialog.chooseFile(SHEET)
    await dialog.clickSheet([0, 0])
    expect(dialog.frames()).toEqual(['0,0 16x16'])
    await save({ editor })

    expect(api.requests(CREATE)[0]).toMatchObject({ tileWidth: 16, tileHeight: 16, columns: 6, rows: 2 })
  })

  it('keeps frames when replacing a sheet and uses the latest filename', async () => {
    const { api, editor, dialog } = await openImport()
    await dialog.chooseFile(SHEET)
    await dialog.clickSheet([16, 0])
    await dialog.chooseFile(makePng('Knight.v2.PNG'))
    expect(dialog.frames()).toEqual(['16,0 16x16'])
    await save({ editor })
    expect(api.requests(CREATE)[0]).toMatchObject({ name: 'Knight.v2' })
  })

  it('stays open when saving fails and can be saved again', async () => {
    const { api, editor, dialog } = await openImport()
    api.when(CREATE, { status: 500 })
    await dialog.chooseFile(SHEET)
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
    await dialog.chooseFile(SHEET)
    await dialog.clickSheet([0, 0])
    await save({ editor })
    expect(dialog.error()).toBe('Failed to save sprite. Tileset name is not allowed.')
  })

  it('requires a nonblank filename', async () => {
    const { dialog } = await openImport()
    await dialog.chooseFile(makePng('  .png'))
    expect(dialog.error()).toContain('1 to 120 characters')
    expect(dialog.isEnabled('Save')).toBe(false)
  })

  it('rejects a file that is too large', async () => {
    const { dialog } = await openImport()
    const file = makePng('sheet.png')
    Object.defineProperty(file, 'size', { value: 7_499_983 })
    await dialog.chooseFile(file)
    expect(dialog.isEnabled('Save')).toBe(false)
    expect(dialog.error()).toBe('The image is too large. At most 7.5 MB are allowed.')
  })

  it('is empty again after it was closed', async () => {
    const { editor, dialog } = await openImport()
    await dialog.chooseFile(SHEET)
    await dialog.clickSheet([0, 0])
    await editor.clickButton('Cancel')
    await editor.clickButton('Discard')
    await editor.wait(500)
    await dialog.openImport()

    expect(editor.hasText('Upload new image')).toBe(true)
    await dialog.chooseFile(SHEET)
    expect(dialog.states()).toEqual(['idle'])
  })

  it('rejects a damaged image until a valid one is chosen', async () => {
    const { api, editor, dialog } = await openImport({ damaged: ['blob:damaged.png'] })
    await dialog.chooseFile(makePng('damaged.png'))
    expect(dialog.error()).toBe('Failed to load image. Make sure it is a valid PNG.')
    expect(editor.hasText('Upload new image')).toBe(true)
    expect(dialog.isEnabled('Save')).toBe(false)

    await dialog.chooseFile(SHEET)
    expect(dialog.error()).toBeNull()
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
  })

  it('cannot save while an image is loading, and uses only the latest file', async () => {
    const { canvas, editor, dialog } = await openImport({ sizes: { 'blob:slow.png': { width: 32, height: 32 } } })
    canvas.hold('blob:slow.png')
    await dialog.chooseFile(makePng('slow.png'))
    expect(dialog.isEnabled('Loading…')).toBe(false)

    await dialog.chooseFile(SHEET)
    canvas.release('blob:slow.png')
    await editor.wait(50)
    expect(editor.hasText('sheet.png')).toBe(true)
    expect(dialog.blocker()).toBe('idle: No frames')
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
    await editor.clickButton('Save')
    await editor.wait(50)
    expect(dialog.isEnabled('Cancel')).toBe(false)
    for (const way of ['a click beside it', 'Escape', 'the close button'] as const) await close(way, app)
    expect(editor.openDialogs()).toHaveLength(1)
    expect(editor.hasText('Discard changes?')).toBe(false)

    await editor.wait(3500)
    expect(editor.openDialogs()).toEqual([])
    await dialog.openEdit('Villain')
    expect(dialog.frames()).toEqual(['48,0 16x16'])
  })
})

it('TESS-421: discards the sheet and custom name on cancellation', async () => {
  const { api, editor, dialog } = await openImport()
  await editor.typeInto('Sprite name', 'Oktorok')
  await dialog.chooseFile(SHEET)
  expect(editor.fieldValue('Sprite name')).toBe('Oktorok')
  await editor.clickButton('Cancel')
  await editor.wait(500)
  await editor.clickButton('Discard')
  await editor.wait(500)
  await dialog.openImport()
  expect(editor.fieldValue('Sprite name')).toBe('')
  expect(editor.hasText('sheet.png')).toBe(false)
  expect(api.requests(CREATE)).toEqual([])
})

it('TESS-421: reuses only the sheet and reloads independent enemy sprites', async () => {
  const { api, editor, dialog, store } = await openImport({ sizes: { [SHEET_DATA_URL]: { width: 64, height: 32 } } })
  await dialog.chooseFile(SHEET)
  expect(editor.fieldValue('Sprite name')).toBe('sheet')
  await dialog.clickSheet([0, 0])
  await editor.typeInto('Sprite name', '   ')
  expect(dialog.isEnabled('Save')).toBe(false)
  await editor.typeInto('Sprite name', ' Oktorok ')
  await save({ editor })

  await dialog.openImport()
  await editor.chooseInDialog('Oktorok')
  await editor.wait(500)
  expect(dialog.frames()).toEqual([])
  await editor.typeInto('Sprite name', 'Moblin')
  await dialog.clickSheet([32, 0])
  await save({ editor })
  expect(api.requests(CREATE)).toMatchObject([
    { name: 'Oktorok', imageUrl: SHEET_DATA_URL },
    { name: 'Moblin', imageUrl: SHEET_DATA_URL },
  ])

  await act(async () => { store.dispatch(editorApi.util.resetApiState()) })
  await editor.wait(1000)
  await editor.openMenu('Enemies', 'Configure Enemies…')
  await editor.wait(500)
  await editor.clickButton('New enemy')
  await editor.wait(500)
  for (const name of ['Oktorok', 'Moblin']) {
    await editor.chooseInDialog(name)
    await editor.wait(500)
    expect(document.querySelector('[role="dialog"] [role="combobox"]')?.textContent).toBe(name)
  }
  await editor.clickButton('Cancel')
  await editor.wait(500)
  await editor.clickButton('Discard')
  await editor.wait(500)
  await dialog.openEdit('Moblin')
  expect(dialog.frames()).toEqual(['32,0 16x16'])
  await dialog.clickSheet([48, 0])
  await save({ editor })
  const moblin = api.data.tilesets.find(sprite => sprite.name === 'Moblin')
  expect(moblin?.metadata).toMatchObject({ states: [{ frames: [makeFrame(32, 0), makeFrame(48, 0)] }] })
  await dialog.openEdit('Oktorok')
  expect(dialog.frames()).toEqual(['0,0 16x16'])
})
