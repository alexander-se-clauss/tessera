// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import type { TilesetRequest } from '../tilesets'
import { HERO_ID } from './harness/fixtures'
import { makePng } from './harness/canvasStub'
import { HERO_IMAGE, IDLE, makeFrame, makeState, openEdit, save, WALK } from './harness/spriteDialog'

const UPDATE = `PUT /api/tilesets/${HERO_ID}`
const SHEET = makePng('sheet.png')
const SHEET_DATA_URL = `data:image/png;base64,${btoa('content of sheet.png')}`

describe('editing a sprite', () => {
  it('TESS-250: renames a state without losing its selected frame or tag', async () => {
    const walk = { ...WALK, frames: [...WALK.frames, makeFrame(16, 16, { duration: 150, offsetX: 2 })] }
    const { editor, dialog, api } = await openEdit([IDLE, walk])
    expect(editor.hasButton('Rename state')).toBe(false)
    await dialog.selectState('walk_down')
    await dialog.selectFrame(2)
    await editor.clickButton('Rename state')
    await editor.typeInto('State name', ' ')
    expect(editor.hasText('Name is empty')).toBe(true)
    await editor.typeInto('State name', 'idle')
    expect(editor.hasText('Duplicate name')).toBe(true)
    await editor.typeInto('State name', 'run_down')
    await editor.clickButton('Rename')
    await editor.wait(300)
    expect(dialog.selectedFrame()).toBe(2)
    await save({ editor })
    expect(api.requests<TilesetRequest>(UPDATE)[0].metadata?.states).toEqual([IDLE, { ...walk, name: 'run_down' }])
  })

  it('TESS-423: appends the same region and flips only the selected copy', async () => {
    const frame = makeFrame(16, 0, { duration: 150 })
    const { api, editor, dialog, canvas } = await openEdit([makeState('idle', [frame])])
    await editor.clickButton('Add frame')
    const toggle = () => editor.clickText('Flip this frame horizontally')
    const orientations = () => dialog.timelineCanvases().map(item => canvas.drawnOn(item)[0].isMirrored ?? false)
    await toggle()
    expect(orientations()).toEqual([false, true])
    await save({ editor })
    expect(api.requests(UPDATE)).toEqual([expect.objectContaining({
      imageUrl: HERO_IMAGE,
      metadata: expect.objectContaining({ states: [makeState('idle', [frame, { ...frame, flipX: true }])] }),
    })])
    await dialog.openEdit('Hero')
    expect(orientations()).toEqual([false, true])
    await dialog.selectFrame(2)
    await toggle()
    expect(orientations()).toEqual([false, false])
    await save({ editor })
    expect(api.requests<TilesetRequest>(UPDATE).at(-1)?.metadata?.states).toEqual([
      makeState('idle', [frame, { ...frame, flipX: false }]),
    ])
    expect(api.requests('POST /api/tilesets')).toHaveLength(0)
  })

  it('loads the sprite and saves it unchanged', async () => {
    const { api, editor, dialog } = await openEdit(undefined, undefined, { blockedColors: ['#ff00ff'] })
    expect(dialog.states()).toEqual(['idle', 'walk_down'])
    expect(dialog.activeState()).toBe('idle')
    expect(editor.hasText('#ff00ff')).toBe(true)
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
    expect(dialog.states()).toEqual(['idle'])
  })

  it('replaces the image', async () => {
    const { api, editor, dialog } = await openEdit(undefined, { sizes: { 'blob:sheet.png': { width: 128, height: 64 } } })
    await dialog.chooseFile(SHEET)
    await save({ editor })

    expect(api.requests(UPDATE)[0]).toMatchObject({ name: 'Hero', imageUrl: SHEET_DATA_URL, columns: 8, rows: 4 })
  })

  it('keeps the previous image when the chosen one is damaged', async () => {
    const { api, editor, dialog } = await openEdit(undefined, { damaged: ['blob:damaged.png'] })
    await dialog.chooseFile(makePng('damaged.png'))
    expect(dialog.error()).toBe('Failed to load image. Make sure it is a valid PNG.')
    expect(document.querySelector('section[aria-label="Image"]')?.textContent).toContain('Hero')
    expect(document.querySelector('img[alt="sprite sheet"]')?.getAttribute('src')).toBe(HERO_IMAGE)
    await save({ editor })

    expect(api.requests<TilesetRequest>(UPDATE)[0].imageUrl).toBe(HERO_IMAGE)
  })

  it.each([
    ['an incomplete column and row', { width: 100, height: 40 }, { columns: 6, rows: 2 }],
    ['less than one frame', { width: 10, height: 12 }, { columns: 1, rows: 1 }],
  ])('uses the real size of an image with %s', async (_name, size, grid) => {
    const { editor, dialog } = await openEdit([makeState('idle', [])], { sizes: { [HERO_IMAGE]: size } }, grid)
    const { width, height } = size
    await editor.clickButton('Drag region')
    await dialog.drag([0, 0], [width, height])
    expect(dialog.frames()).toEqual([`0,0 ${width}x${height}`])

  })

  it('does not apply the size of the stored image to a chosen one', async () => {
    const { api, canvas, editor, dialog } = await openEdit(undefined, { sizes: { 'blob:sheet.png': { width: 128, height: 64 } }, held: [HERO_IMAGE] })
    await dialog.chooseFile(SHEET)
    canvas.release(HERO_IMAGE)
    await save({ editor })
    expect(api.requests(UPDATE)[0]).toMatchObject({ columns: 8, rows: 4 })
  })

  it('cannot save when a smaller image does not contain all frames', async () => {
    const { editor, dialog } = await openEdit(undefined, { sizes: { 'blob:sheet.png': { width: 24, height: 16 } } })
    await dialog.chooseFile(SHEET)
    expect(dialog.isEnabled('Save')).toBe(false)
    // The second frame is still partly visible.
    expect(dialog.stateMessage('idle')).toBe('Frame 3 is outside the image')
    expect(dialog.stateMessage('walk_down')).toBe('Frame 1 is outside the image')

    await dialog.selectFrame(3)
    await editor.clickButton('Delete frame')
    await dialog.deleteState('walk_down')
    expect(dialog.isEnabled('Save')).toBe(true)
  })
})

describe('states', () => {
  it('TESS-393: saves edits and deletion only for the chosen sword direction', async () => {
    const left = makeState('sword_left', [makeFrame(16, 0), makeFrame(16, 16)], 'custom')
    const right = makeState('sword_right', [makeFrame(32, 0), makeFrame(32, 16)], 'custom')
    const { api, editor, dialog } = await openEdit([IDLE, left, right])
    await dialog.selectState('sword')
    await editor.clickButton('Right')
    await dialog.changeSetting('Duration', '325')
    await editor.clickButton('Left')
    expect(dialog.setting('Duration')).toBe(String(left.frames[0].duration))
    await editor.clickButton('Delete state sword_left')
    await save({ editor })
    expect(api.requests<TilesetRequest>(UPDATE)[0].metadata).toMatchObject({
      states: [IDLE, { ...right, frames: [{ ...right.frames[0], duration: 325 }, right.frames[1]] }],
    })
  })

  it('TESS-393: offers separate creation controls before the first action exists', async () => {
    const { editor } = await openEdit([IDLE])
    expect(editor.hasButton('Add state')).toBe(true)
    await editor.clickButton('Add action')
    expect(editor.isButtonDisabled('Create action')).toBe(true)
    expect(editor.hasText('Directional')).toBe(false)
    await editor.typeInto('New action name', 'Swing')
    await editor.pressKeyIn('New action name', 'Enter')
    expect(editor.hasButton('Action Swing')).toBe(true)
    await editor.clickButton('Add state')
    await editor.clickButton('Close animation picker')
    expect(editor.hasButton('Add action')).toBe(true)
  })

  it('TESS-394: adds all four directions of a preset as one row', async () => {
    const { api, editor, dialog } = await openEdit([IDLE])
    await editor.clickButton('Add state')
    await editor.clickButton('push')
    expect(editor.hasButton('Up')).toBe(false)
    await editor.clickButton('Add push')
    await editor.wait(500)
    expect(dialog.states()).toEqual(['idle', 'push'])
    for (const side of ['Up', 'Down', 'Left', 'Right']) {
      await editor.clickButton(side)
      await dialog.clickSheet([0, 0])
    }

    await editor.clickButton('Add state')
    expect(editor.isButtonDisabled('push')).toBe(true)
    await editor.clickButton('Close animation picker')
    await save({ editor })
    expect(api.requests<TilesetRequest>(UPDATE)[0].metadata?.states).toEqual([
      IDLE,
      ...['push_up', 'push_down', 'push_left', 'push_right'].map((name) => ({ id: expect.any(String), name, tag: 'push', frames: [makeFrame(0, 0)] })),
    ])
  })

  it('adds only the missing directions and activates the first one', async () => {
    const { editor, dialog } = await openEdit()
    await editor.clickButton('Add state')
    await editor.clickButton('walk')
    await editor.clickButton('Add missing directions')
    await editor.wait(500)

    // walk_down exists already.
    expect(dialog.states()).toEqual(['idle', 'walk'])
    expect(dialog.activeState()).toBe('walk_up')
    for (const side of ['Down', 'Left', 'Right', 'Up']) {
      await editor.clickButton(side)
      expect(dialog.activeState()).toBe('walk_' + side.toLowerCase())
      expect(dialog.frames()).toEqual(side === 'Down' ? ['0,16 16x16'] : [])
    }
    expect(dialog.isEnabled('Save')).toBe(false)
  })

  it('TESS-396: mirrors a direction, saves the link and unlinks it after reopening', async () => {
    const left = makeState('walk_left', [makeFrame(16, 0), makeFrame(32, 0)])
    const right = makeState('walk_right', [makeFrame(48, 0)])
    const { api, canvas, editor, dialog } = await openEdit([IDLE, left, right])
    const saved = () => api.requests<TilesetRequest>(UPDATE).at(-1)!.metadata?.states
    const thumbnails = () => dialog.timelineCanvases().map((item) => canvas.drawnOn(item)[0]).map(({ source, isMirrored }) => [source[0], isMirrored ?? false])
    await dialog.selectState('walk')
    expect(editor.hasButton('Mirror right')).toBe(true)
    await editor.clickButton('Right')
    await editor.clickButton('Mirror left')
    expect(thumbnails()).toEqual([[48, false]])
    await editor.clickButton('Replace 1 frame?')
    expect(editor.hasText('Right mirrors left')).toBe(true)
    expect(thumbnails()).toEqual([[16, true], [32, true]])
    expect(dialog.blocker()).toBeNull()
    // The other side has frames of its own, but none that it could mirror.
    await editor.clickButton('Edit left')
    expect(editor.hasButton('Mirror right')).toBe(false)
    await save({ editor })
    expect(saved()).toEqual([IDLE, left, { ...right, frames: [], mirrorOf: left.id }])

    await dialog.openEdit('Hero')
    await dialog.selectState('walk')
    await dialog.clickSheet([48, 16])
    await editor.clickButton('Right')
    expect(thumbnails()).toEqual([[16, true], [32, true], [48, true]])
    await editor.clickButton('Unlink')
    expect(thumbnails()).toEqual([[16, true], [32, true], [48, true]])
    await dialog.changeSetting('Duration', '90')
    await save({ editor })
    expect(saved()).toEqual([IDLE, { ...left, frames: [...left.frames, makeFrame(48, 16)] }, {
      ...right, frames: [makeFrame(16, 0, { flipX: true, duration: 90 }), makeFrame(32, 0, { flipX: true }), makeFrame(48, 16, { flipX: true })],
    }])
  })

  it.each([['Left', 'Right'], ['Right', 'Left'], ['Up', 'Down'], ['Down', 'Up']])('TESS-417: lets %s mirror %s, also after reopening', async (side, other) => {
    const source = makeState(`walk_${other.toLowerCase()}`, [makeFrame(16, 0, { duration: 70 })])
    const target = makeState(`walk_${side.toLowerCase()}`, [])
    const { api, canvas, editor, dialog } = await openEdit([IDLE, source, target])
    const isVertical = side === 'Up' || side === 'Down'
    const thumbnail = () => canvas.drawnOn(dialog.timelineCanvases()[0])[0]
    const mirror = { side: `Mirror ${side.toLowerCase()}`, other: `Mirror ${other.toLowerCase()}` }
    await dialog.selectState('walk')
    await editor.clickButton(other)
    expect(editor.hasButton(mirror.side)).toBe(false)
    await editor.clickButton(side)
    await editor.clickButton(mirror.other)
    await editor.clickButton(other)
    expect(editor.hasButton(mirror.side)).toBe(false)
    await save({ editor })
    expect(api.requests<TilesetRequest>(UPDATE).at(-1)!.metadata?.states).toEqual([IDLE, source, { ...target, mirrorOf: source.id }])

    await dialog.openEdit('Hero')
    await dialog.selectState('walk')
    await editor.clickButton(side)
    const reflected = isVertical ? { isUpsideDown: true } : { isMirrored: true }
    expect(thumbnail()).toEqual({ image: HERO_IMAGE, source: [16, 0, 16, 16], target: [0, 0, 16, 16], ...reflected })
    await editor.clickButton('Unlink')
    expect(thumbnail()).toMatchObject(reflected)
    // Both sides have frames now, so each could mirror the other one.
    expect(editor.hasButton(mirror.other)).toBe(true)
    await editor.clickButton(other)
    expect(editor.hasButton(mirror.side)).toBe(true)
    await save({ editor })
    expect(api.requests<TilesetRequest>(UPDATE).at(-1)!.metadata?.states).toEqual([
      IDLE, source, { ...target, frames: [makeFrame(16, 0, { duration: 70, ...(isVertical ? { flipY: true } : { flipX: true }) })] },
    ])
  })

  it('TESS-396: reports a mirrored direction whose source is deleted', async () => {
    const left = makeState('walk_left', [makeFrame(16, 0)])
    const { editor, dialog } = await openEdit([IDLE, left, { ...makeState('walk_right', []), mirrorOf: left.id }])
    await dialog.selectState('walk')
    await editor.clickButton('Delete state walk_left')
    expect(dialog.blocker()).toBe('walk_right: Mirrors a deleted direction')
    await dialog.selectState('walk_right')
    expect(editor.hasText('Right mirrors a deleted direction')).toBe(true)
    await editor.clickButton('Unlink')
    expect(dialog.blocker()).toBe('walk_right: No frames')
  })

  it('adds a state without directions', async () => {
    const { editor, dialog } = await openEdit()
    await editor.clickButton('Add state')
    await editor.clickButton('jump')
    await editor.clickButton('Add jump')
    await editor.wait(500)

    expect(dialog.states()).toEqual(['idle', 'walk_down', 'jump'])
  })

  it('TESS-441: adds one drown state, saves and reloads it', async () => {
    const { api, editor, dialog } = await openEdit([IDLE])
    await editor.clickButton('Add state')
    await editor.clickButton('drown')
    await editor.clickButton('Add drown')
    await editor.wait(500)
    await dialog.clickSheet([48, 16])
    await save({ editor })
    expect(api.requests<TilesetRequest>(UPDATE)[0].metadata?.states).toEqual([
      IDLE, { id: expect.any(String), name: 'drown', tag: 'drown', frames: [makeFrame(48, 16)] },
    ])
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

  it('says that a state has no frames, whether it is active or not', async () => {
    const { dialog } = await openEdit([IDLE, makeState('walk_up', [])])
    for (const active of ['idle', 'walk_up']) {
      await dialog.selectState(active)
      expect(dialog.stateMessage('walk_up')).toBe('No frames')
      expect(dialog.stateMessage('idle')).toBeNull()
      expect(dialog.blocker()).toBe('walk_up: No frames')
      expect(dialog.isEnabled('Save')).toBe(false)
    }

    await dialog.clickSheet([0, 0])
    expect(dialog.stateMessage('walk_up')).toBeNull()
    expect(dialog.blocker()).toBeNull()
    expect(dialog.isEnabled('Save')).toBe(true)
  })

  it('shows no button beside the name of the active state', async () => {
    const { dialog } = await openEdit()
    expect(dialog.activeState()).toBe('idle')
    expect(dialog.buttonsBesideActiveState()).toEqual([])
  })

  it('activates the first state when the active one is deleted', async () => {
    const { dialog } = await openEdit([IDLE, WALK, makeState('jump', [makeFrame(48, 0)])])
    await dialog.selectState('jump')
    await dialog.deleteState('walk_down')
    expect(dialog.activeState()).toBe('jump')

    await dialog.deleteState('jump')
    expect(dialog.states()).toEqual(['idle'])
    expect(dialog.activeState()).toBe('idle')
  })

  it('does not delete the first idle state', async () => {
    const { dialog } = await openEdit()
    expect(dialog.canDeleteState('idle')).toBe(false)
    expect(dialog.canDeleteState('walk_down')).toBe(true)
  })

  it('keeps a state on right click', async () => {
    const { dialog } = await openEdit()
    await dialog.rightClickState('idle')
    await dialog.rightClickState('walk_down')
    expect(dialog.states()).toEqual(['idle', 'walk_down'])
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

  // The selection after removing other frames is tested in `spriteDraft.test.ts`.
  it('removes a frame with a click on the sheet and keeps the selected one', async () => {
    const { dialog } = await openEdit()
    await dialog.selectFrame(2)
    await dialog.clickSheet([0, 0])
    expect(dialog.frames()).toEqual(['16,0 16x16', '32,0 16x16'])
    expect(dialog.selectedFrame()).toBe(1)
  })

  it('removes the selected frame with "Delete frame"', async () => {
    const { editor, dialog } = await openEdit()
    await dialog.selectFrame(2)
    await editor.clickButton('Delete frame')
    expect(dialog.frames()).toEqual(['0,0 16x16', '32,0 16x16'])

    await editor.clickButton('Delete frame')
    await editor.clickButton('Delete frame')
    expect(dialog.states()[0]).toBe('idle')
    expect(dialog.frames()).toEqual([])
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
    expect(editor.hasButton('Pause animation')).toBe(true)
    await dialog.selectState('walk_down')
    expect(editor.hasButton('Pause animation')).toBe(false)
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

  // The rules are tested in `useNumberField.test.ts`.
  it('limits duration and offset, also with the arrows', async () => {
    const { dialog } = await openEdit()
    for (const [name, value, limited, direction] of [
      ['Duration', '0', '1', 'Down'],
      ['Duration', '10000', '9999', 'Up'],
      ['Offset X', '20', '15', 'Up'],
      ['Offset X', '-20', '-15', 'Down'],
      ['Offset Y', '20', '15', 'Up'],
      ['Offset Y', '-20', '-15', 'Down'],
    ] as const) {
      await dialog.changeSetting(name, value)
      await dialog.leaveSetting(name)
      expect(dialog.setting(name)).toBe(limited)
      await dialog.stepSetting(name, direction)
      expect(dialog.setting(name)).toBe(limited)
    }
  })

  it('can clear and retype duration and offset', async () => {
    const { dialog } = await openEdit()
    for (const [name, previous, typed] of [['Duration', '150', '80'], ['Offset X', '0', '-7'], ['Offset Y', '0', '-7']] as const) {
      await dialog.changeSetting(name, '')
      expect(dialog.setting(name)).toBe('')
      await dialog.leaveSetting(name)
      expect(dialog.setting(name)).toBe(previous)

      await dialog.changeSetting(name, '')
      await dialog.changeSetting(name, typed)
      await dialog.leaveSetting(name)
      expect(dialog.setting(name)).toBe(typed)
    }
  })
})
