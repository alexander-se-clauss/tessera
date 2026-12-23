// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import type { TilesetRequest } from '../model/types'
import type { SpriteState } from '../sprites/types/sprite'
import { HERO_ID } from './harness/fixtures'
import { makePng, stubCanvas } from './harness/canvasStub'
import { renderEditor } from './harness/renderEditor'
import { createSpriteDialogDriver, HERO_IMAGE, makeFrame, makeSprite, makeState, setHero } from './harness/spriteDialog'

const CREATE = 'POST /api/projects/1/tilesets'
const UPDATE = `PUT /api/tilesets/${HERO_ID}`
const SHEET = makePng('sheet.png')
const SHEET_DATA_URL = `data:image/png;base64,${btoa('content of sheet.png')}`

const IDLE = makeState('idle', [makeFrame(0, 0), makeFrame(16, 0), makeFrame(32, 0)])
const WALK = makeState('walk_down', [makeFrame(0, 16)])

type Options = Parameters<typeof stubCanvas>[0]

async function openImport(options?: Options) {
  const app = await renderEditor()
  const canvas = stubCanvas({ ...options, sizes: { 'blob:sheet.png': { width: 64, height: 32 }, ...options?.sizes } })
  const dialog = createSpriteDialogDriver(app.editor)
  await dialog.openImport()
  return { ...app, canvas, dialog }
}

/** Opens the sprite "Hero" for editing. It has a 64x32 image. */
async function openEdit(states: SpriteState[] = [IDLE, WALK], options?: Options, sprite?: Parameters<typeof makeSprite>[3]) {
  const app = await renderEditor({
    data: (data) => setHero(data, makeSprite(HERO_ID, 'Hero', states, sprite), makeSprite(31, 'Villain', [makeState('idle', [makeFrame(48, 0)])])),
  })
  const canvas = stubCanvas({ ...options, sizes: { [HERO_IMAGE]: { width: 64, height: 32 }, 'blob:sheet.png': { width: 64, height: 32 }, ...options?.sizes } })
  const dialog = createSpriteDialogDriver(app.editor)
  await dialog.openEdit('Hero')
  return { ...app, canvas, dialog }
}

/** Continues from the states step and saves. */
async function save({ editor }: Pick<Awaited<ReturnType<typeof openEdit>>, 'editor'>) {
  await editor.clickButton('Next')
  await editor.clickButton('Save')
  await editor.wait(1000)
}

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

    expect(dialog.states()).toEqual(['idle 0f'])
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

  it.each([
    ['Sprite name', 'x'.repeat(120), 'x'.repeat(121), 'At most 120 characters, now 121.'],
    ['Frame width', '256', '257', 'At most 256 px.'],
    ['Frame height', '256', '257', 'At most 256 px.'],
  ])('reports the limit of "%s"', async (label, allowed, rejected, message) => {
    const { editor, dialog } = await openImport()
    await editor.typeInto('Sprite name', 'Knight')
    await dialog.chooseFile(SHEET)
    await editor.typeInto(label, rejected)
    expect(editor.hasText(message)).toBe(true)
    expect(dialog.isEnabled('Next')).toBe(false)

    await editor.typeInto(label, allowed)
    expect(editor.hasText(message)).toBe(false)
    expect(dialog.isEnabled('Next')).toBe(true)
  })

  it('reports too many columns and rows for the frame size', async () => {
    const { editor, dialog } = await openImport({ sizes: { 'blob:sheet.png': { width: 5130, height: 5120 } } })
    await editor.typeInto('Sprite name', 'Knight')
    await dialog.chooseFile(SHEET)
    await editor.typeInto('Frame width', '10')
    await editor.typeInto('Frame height', '10')
    expect(editor.hasText('At most 512 columns, now 513. Use wider frames.')).toBe(true)
    expect(dialog.isEnabled('Next')).toBe(false)
    await editor.typeInto('Frame width', '11')
    expect(dialog.isEnabled('Next')).toBe(true)
  })

  it.each([[7_499_982, true], [7_499_983, false]])('compares the size of the image as a data URL with the limit: %i bytes', async (size, allowed) => {
    const { editor, dialog } = await openImport()
    await editor.typeInto('Sprite name', 'Knight')
    const file = makePng('sheet.png')
    Object.defineProperty(file, 'size', { value: size })
    await dialog.chooseFile(file)
    expect(dialog.isEnabled('Next')).toBe(allowed)
    expect(dialog.error()).toBe(allowed ? null : 'The image is too large. At most 7.5 MB are allowed.')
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
    expect(dialog.states()).toEqual(['idle 0f'])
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

  it.each(['Frame width', 'Frame height'])('can clear and retype "%s"', async (label) => {
    const { editor, dialog } = await openImport()
    await editor.typeInto(label, '')
    expect(dialog.fieldValue(label)).toBe('')
    await editor.typeInto(label, '3')
    await editor.typeInto(label, '32')
    await dialog.leaveField(label)
    expect(dialog.fieldValue(label)).toBe('32')
  })

  it.each([
    ['', '16'],
    ['0', '1'],
    ['-4', '1'],
    ['20.7', '20'],
  ])('corrects the frame width "%s" to %s when the field loses focus', async (typed, corrected) => {
    const { editor, dialog } = await openImport()
    await editor.typeInto('Frame width', typed)
    expect(dialog.fieldValue('Frame width')).toBe(typed)
    await dialog.leaveField('Frame width')
    expect(dialog.fieldValue('Frame width')).toBe(corrected)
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
    expect(dialog.states()).toEqual(['idle 4f', 'walk_down 1f'])

    await close(way, app)
    await editor.clickButton('Discard')
    await editor.wait(500)
    expect(editor.openDialogs()).toEqual([])
    expect(api.requests(UPDATE)).toEqual([])
    await dialog.openEdit('Hero')
    expect(dialog.states()).toEqual(['idle 3f', 'walk_down 1f'])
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

describe('editing a sprite', () => {
  it('loads the sprite and saves it unchanged', async () => {
    const { api, editor, dialog } = await openEdit(undefined, undefined, { blockedColors: ['#ff00ff'] })
    expect(dialog.states()).toEqual(['idle 3f', 'walk_down 1f'])
    expect(dialog.activeState()).toBe('idle')
    expect(editor.hasText('#ff00ff')).toBe(true)
    await editor.clickButton('Back')
    expect(['Sprite name', 'Frame width', 'Frame height'].map(dialog.fieldValue)).toEqual(['Hero', '16', '16'])
    await editor.clickButton('Next')
    await save({ editor })

    expect(api.requests(UPDATE)).toEqual([{
      name: 'Hero',
      imageUrl: HERO_IMAGE,
      assetType: 'character',
      tileWidth: 16,
      tileHeight: 16,
      columns: 4,
      rows: 2,
      margin: 0,
      spacing: 0,
      metadata: { kind: 'sprite', states: [IDLE, WALK], blockedColors: ['#ff00ff'], baseFrameWidth: 16, baseFrameHeight: 16 },
    }])
    expect(editor.openDialogs()).toEqual([])
  })

  it('starts with an empty idle state when the sprite has no states', async () => {
    const { dialog } = await openEdit([])
    expect(dialog.states()).toEqual(['idle 0f'])
  })

  it('replaces the image', async () => {
    const { api, editor, dialog } = await openEdit(undefined, { sizes: { 'blob:sheet.png': { width: 128, height: 64 } } })
    await editor.clickButton('Back')
    await dialog.chooseFile(SHEET)
    expect(editor.hasText('Sheet: 128×64px')).toBe(true)
    await editor.clickButton('Next')
    await save({ editor })

    expect(api.requests(UPDATE)[0]).toMatchObject({ imageUrl: SHEET_DATA_URL, columns: 8, rows: 4 })
  })

  it('keeps the previous image when the chosen one is damaged', async () => {
    const { api, editor, dialog } = await openEdit(undefined, { damaged: ['blob:damaged.png'] })
    await editor.clickButton('Back')
    await dialog.chooseFile(makePng('damaged.png'))
    expect(dialog.error()).toBe('Failed to load image. Make sure it is a valid PNG.')
    expect(editor.hasText('Choose PNG')).toBe(true)
    await editor.clickButton('Next')
    expect(document.querySelector('img[alt="sprite sheet"]')?.getAttribute('src')).toBe(HERO_IMAGE)
    await save({ editor })

    expect(api.requests<TilesetRequest>(UPDATE)[0].imageUrl).toBe(HERO_IMAGE)
  })

  it.each([
    ['only complete columns and rows', { width: 64, height: 32 }, { columns: 4, rows: 2 }],
    ['an incomplete column', { width: 100, height: 32 }, { columns: 6, rows: 2 }],
    ['an incomplete row', { width: 64, height: 40 }, { columns: 4, rows: 2 }],
    ['less than one frame', { width: 10, height: 12 }, { columns: 1, rows: 1 }],
  ])('uses the real size of an image with %s', async (_name, size, grid) => {
    const { editor, dialog } = await openEdit([makeState('idle', [])], { sizes: { [HERO_IMAGE]: size } }, grid)
    const { width, height } = size
    await editor.clickButton('Drag region')
    await dialog.drag([0, 0], [width, height])
    expect(dialog.frames()).toEqual([`0,0 ${width}x${height}`])

    await editor.clickButton('Back')
    expect(editor.hasText(`Sheet: ${width}×${height}px`)).toBe(true)
  })

  it('keeps the real size after the frame size was changed and saved', async () => {
    const { api, editor, dialog } = await openEdit([IDLE], { sizes: { [HERO_IMAGE]: { width: 100, height: 40 } } }, { columns: 6, rows: 2 })
    await editor.clickButton('Back')
    await editor.typeInto('Frame width', '30')
    await editor.typeInto('Frame height', '30')
    await editor.clickButton('Next')
    await save({ editor })
    expect(api.requests(UPDATE)[0]).toMatchObject({ tileWidth: 30, tileHeight: 30, columns: 3, rows: 1 })

    await dialog.openEdit('Hero')
    await editor.clickButton('Back')
    expect(editor.hasText('Sheet: 100×40px')).toBe(true)
  })

  it('does not apply the size of the stored image to a chosen one', async () => {
    const { editor, dialog } = await openEdit(undefined, { sizes: { 'blob:sheet.png': { width: 128, height: 64 } } })
    await editor.clickButton('Back')
    await dialog.chooseFile(SHEET)
    await editor.wait(500)
    expect(editor.hasText('Sheet: 128×64px')).toBe(true)
  })

  it('cannot continue when a smaller image does not contain all frames', async () => {
    const { editor, dialog } = await openEdit(undefined, { sizes: { 'blob:sheet.png': { width: 24, height: 16 } } })
    await editor.clickButton('Back')
    await dialog.chooseFile(SHEET)
    await editor.clickButton('Next')
    expect(dialog.isEnabled('Next')).toBe(false)
    // The second frame is still partly visible.
    expect(editor.hasText('Frame 3 is outside the image')).toBe(true)
    expect(editor.hasText('Frame 1 is outside the image')).toBe(true)

    await dialog.selectFrame(3)
    await editor.clickButton('Delete frame')
    await dialog.deleteState('walk_down')
    expect(dialog.isEnabled('Next')).toBe(true)
  })

})

describe('states', () => {
  it('explains when the idle animation is used', async () => {
    const { editor } = await openEdit()
    expect(editor.hasText('"idle" plays while the player stands. A state named "idle_left" replaces it when the player looks left. Other directions work the same way.')).toBe(true)
  })

  it('adds one state per direction and activates the first one', async () => {
    const { editor, dialog } = await openEdit()
    await editor.clickButton('Add state')
    await editor.clickText('walk')
    await editor.clickText('Select all four')
    await editor.clickButton('Add 3 states')
    await editor.wait(500)

    // walk_down exists already.
    expect(dialog.states()).toEqual(['idle 3f', 'walk_down 1f', 'walk_up 0f', 'walk_left 0f', 'walk_right 0f'])
    expect(dialog.activeState()).toBe('walk_up')
    expect(dialog.isEnabled('Next')).toBe(false)
  })

  it('adds a state without directions', async () => {
    const { editor, dialog } = await openEdit()
    await editor.clickButton('Add state')
    await editor.clickText('jump')
    await editor.clickButton('Add 1 state')
    await editor.wait(500)

    expect(dialog.states()).toEqual(['idle 3f', 'walk_down 1f', 'jump 0f'])
  })

  it('adds a state with a custom name and saves its tag', async () => {
    const { api, editor, dialog } = await openEdit([IDLE])
    await editor.clickButton('Add state')
    await dialog.typeStateName(' dance ')
    await editor.clickButton('Add')
    await editor.wait(500)
    expect(dialog.activeState()).toBe('dance')
    await dialog.clickSheet([48, 16])
    await save({ editor })

    expect(api.requests<TilesetRequest>(UPDATE)[0].metadata?.states).toEqual([
      IDLE, { id: expect.any(String), name: 'dance', tag: 'custom', frames: [makeFrame(48, 16)] },
    ])
  })

  it('does not add a name twice', async () => {
    const { editor, dialog } = await openEdit()
    await editor.clickButton('Add state')
    await dialog.typeStateName('walk_down')
    expect(dialog.isEnabled('Add')).toBe(false)
    await dialog.typeStateName('walk_down2')
    expect(dialog.isEnabled('Add')).toBe(true)
  })

  it.each([
    ['is active', 'walk_up'],
    ['is not active', 'idle'],
  ])('says that a state has no frames when it %s', async (_name, active) => {
    const { editor, dialog } = await openEdit([IDLE, makeState('walk_up', [])])
    await dialog.selectState(active)
    expect(dialog.stateMessage('walk_up')).toBe('No frames')
    expect(dialog.stateMessage('idle')).toBeNull()
    expect(dialog.blocker()).toBe('walk_up: No frames')

    await dialog.selectState('walk_up')
    await dialog.clickSheet([0, 0])
    expect(dialog.stateMessage('walk_up')).toBeNull()
    expect(dialog.blocker()).toBeNull()
    await editor.clickButton('Next')
    expect(dialog.blocker()).toBeNull()
  })

  it.each([
    ['two states with the same name', [IDLE, WALK, { ...WALK, id: 'copy' }], 'walk_down: Duplicate name'],
    ['a state without frames', [IDLE, { ...WALK, frames: [] }], 'walk_down: No frames'],
    ['an idle state without frames', [{ ...IDLE, frames: [] }, WALK], 'idle: No frames'],
    ['no state named "idle"', [WALK], 'A state named "idle" is required.'],
  ])('cannot continue with %s', async (_name, states, reason) => {
    const { dialog } = await openEdit(states)
    expect(dialog.isEnabled('Next')).toBe(false)
    expect(dialog.blocker()).toBe(reason)
  })

  it('shows no button beside the name of the active state', async () => {
    await openEdit()
    expect(document.querySelector('[data-testid="MoreHorizIcon"]')).toBeNull()
  })

  it('activates the first state when the active one is deleted', async () => {
    const { dialog } = await openEdit([IDLE, WALK, makeState('jump', [makeFrame(48, 0)])])
    await dialog.selectState('jump')
    await dialog.deleteState('walk_down')
    expect(dialog.activeState()).toBe('jump')

    await dialog.deleteState('jump')
    expect(dialog.states()).toEqual(['idle 3f'])
    expect(dialog.activeState()).toBe('idle')
  })

  it('does not delete the first idle state', async () => {
    const { dialog } = await openEdit()
    expect(dialog.canDeleteState('idle')).toBe(false)
    expect(dialog.canDeleteState('walk_down')).toBe(true)
  })

  it.each(['idle', 'walk_down'])('keeps a state on right click: %s', async (name) => {
    const { dialog } = await openEdit()
    await dialog.rightClickState(name)
    expect(dialog.states()).toEqual(['idle 3f', 'walk_down 1f'])
    expect(dialog.activeState()).toBe('idle')
  })
})

describe('frames', () => {
  it('selects a new frame', async () => {
    const { canvas, dialog } = await openEdit()
    expect(dialog.selectedFrame()).toBe(1)
    await dialog.clickSheet([48, 16])

    expect(dialog.selectedFrame()).toBe(4)
    expect(dialog.timelineCanvases().map(canvas.sectionsOn)).toEqual([
      `${HERO_IMAGE} 0,0 16x16`, `${HERO_IMAGE} 16,0 16x16`, `${HERO_IMAGE} 32,0 16x16`, `${HERO_IMAGE} 48,16 16x16`,
    ])
  })

  it.each([
    ['before the selected one', 3, [0, 0], ['16,0 16x16', '32,0 16x16'], 2],
    ['after the selected one', 1, [32, 0], ['0,0 16x16', '16,0 16x16'], 1],
    ['that is selected', 2, [16, 0], ['0,0 16x16', '32,0 16x16'], 2],
    ['that is selected and the last one', 3, [32, 0], ['0,0 16x16', '16,0 16x16'], 2],
  ] as const)('keeps a sensible selection after removing a frame %s', async (_name, selected, removed, frames, nowSelected) => {
    const { dialog } = await openEdit()
    await dialog.selectFrame(selected)
    await dialog.clickSheet(removed)

    expect(dialog.frames()).toEqual(frames)
    expect(dialog.selectedFrame()).toBe(nowSelected)
  })

  it('removes the selected frame with "Delete frame"', async () => {
    const { editor, dialog } = await openEdit()
    await dialog.selectFrame(2)
    await editor.clickButton('Delete frame')
    expect(dialog.frames()).toEqual(['0,0 16x16', '32,0 16x16'])

    await editor.clickButton('Delete frame')
    await editor.clickButton('Delete frame')
    expect(dialog.states()[0]).toBe('idle 0f')
    expect(editor.hasButton('Delete frame')).toBe(false)
  })

  it('remembers the selected frame of each state', async () => {
    const { dialog } = await openEdit()
    await dialog.selectFrame(3)
    await dialog.selectState('walk_down')
    expect(dialog.selectedFrame()).toBe(1)
    await dialog.selectState('idle')
    expect(dialog.selectedFrame()).toBe(3)
  })

  it('stops playback when switching to another playable state', async () => {
    const walk = makeState('walk_down', [makeFrame(0, 16), makeFrame(16, 16)])
    const { editor, dialog } = await openEdit([IDLE, walk])
    await editor.clickButton('Play animation')
    expect(document.querySelector('[data-testid="PauseIcon"]')).toBeTruthy()
    await dialog.selectState('walk_down')
    expect(document.querySelector('[data-testid="PauseIcon"]')).toBeNull()
    expect(dialog.selectedFrame()).toBe(1)
  })

  it('saves the remaining colors after unblocking one', async () => {
    const { editor, api } = await openEdit([IDLE], undefined, { blockedColors: ['#ff00ff', '#112233'] })
    await editor.clickText('#ff00ff')
    await save({ editor })
    expect(api.requests<TilesetRequest>(UPDATE)[0].metadata?.blockedColors).toEqual(['#112233'])
  })

  it('changes duration and offset of the selected frame only', async () => {
    const { api, editor, dialog } = await openEdit([IDLE])
    await dialog.selectFrame(2)
    await dialog.changeSetting('Duration', '200')
    await dialog.stepSetting('Duration', 'Up')
    await dialog.changeSetting('Offset X', '3')
    await dialog.stepSetting('Offset Y', 'Down')
    expect(dialog.frames()).toEqual(['0,0 16x16', '19,-1 16x16', '32,0 16x16'])
    await save({ editor })

    expect(api.requests<TilesetRequest>(UPDATE)[0].metadata?.states).toEqual([
      { ...IDLE, frames: [IDLE.frames[0], makeFrame(16, 0, { duration: 201, offsetX: 3, offsetY: -1 }), IDLE.frames[2]] },
    ])
  })

  it.each([
    ['Duration', '0', '1'],
    ['Duration', '-5', '1'],
    ['Duration', '10000', '9999'],
    ['Offset X', '20', '15'],
    ['Offset X', '-20', '-15'],
    ['Offset Y', '20', '15'],
    ['Offset Y', '-20', '-15'],
  ] as const)('limits "%s" %s to %s', async (name, value, limited) => {
    const { dialog } = await openEdit()
    await dialog.changeSetting(name, value)
    await dialog.leaveSetting(name)
    expect(dialog.setting(name)).toBe(limited)
    await dialog.stepSetting(name, limited === '15' || limited === '9999' ? 'Up' : 'Down')
    expect(dialog.setting(name)).toBe(limited)
  })

  it.each([
    ['Duration', '150', '80'],
    ['Offset X', '0', '-7'],
    ['Offset Y', '0', '-7'],
  ] as const)('can clear and retype "%s"', async (name, previous, typed) => {
    const { dialog } = await openEdit()
    await dialog.changeSetting(name, '')
    expect(dialog.setting(name)).toBe('')
    await dialog.leaveSetting(name)
    expect(dialog.setting(name)).toBe(previous)

    await dialog.changeSetting(name, '')
    await dialog.changeSetting(name, typed)
    expect(dialog.setting(name)).toBe(typed)
    await dialog.leaveSetting(name)
    expect(dialog.setting(name)).toBe(typed)
  })
})
