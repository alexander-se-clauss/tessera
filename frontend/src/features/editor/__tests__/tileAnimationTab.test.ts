// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makePng } from './harness/canvasStub'
import { openTile, OUTDOOR_ID, PUT_GROUPS, UNKNOWN_SOURCE, type TileUpload } from './harness/tilesetDialog'

/** Replaces the pixels of the first tile. */
const UPLOAD = `PUT /api/tilesets/${OUTDOOR_ID}/tiles/0/0`

describe('animation', () => {
  const FRAMES = {
    animationFrames: [{ tileId: 1, tileIndex: 0, x: 0, y: 0 }, { tileId: 2, tileIndex: 1, x: 0, y: 0 }],
    animationFrameTileIds: [1, 2],
    animationFrameDuration: 200,
    animationLoop: true,
  }

  it('starts with the tile itself, which cannot be deleted', async () => {
    const { dialog } = await openTile({ tab: 'Animation' })
    expect(dialog.frames()).toEqual(['0,0'])
    expect(dialog.canDeleteFrame(1)).toBe(false)
    expect(dialog.value('Frame duration (ms)')).toBe('120')
  })

  it('adds a region of the image as a frame and uploads all frames', async () => {
    const { api, changes, dialog, savedSettings } = await openTile({ tab: 'Animation' })
    await dialog.click('Add frame')
    expect(dialog.hasText('Click the image or a tile of any group to add it as a frame.')).toBe(true)
    await dialog.clickSource([32, 16])

    expect(dialog.hasText('Click the image or a tile of any group to add it as a frame.')).toBe(false)
    expect(dialog.frames()).toEqual(['0,0', 'tiles.png@32,16'])
    expect(savedSettings('ground', 1)).toEqual({
      animationFrames: [{ tileId: 1, tileIndex: 0, x: 0, y: 0 }, { tileId: 5, tileIndex: 4, x: 0, y: 0 }],
      animationFrameTileIds: [1, 5],
      animationFrameDuration: 120,
      animationLoop: true,
    })
    // The groups are saved after the upload, because the slot of the frame is not known before.
    expect(changes()).toEqual([UPLOAD, PUT_GROUPS])
    const frame = { sourceY: 0, width: 16, height: 16, blockedColors: [], deletedPixels: [] }
    expect(api.requests(UPLOAD)).toEqual([{
      // The server cuts the new frame out of the stored image. The first one is uploaded, because its source is not known.
      sourceImage: '/assets/40.png 0,0 16x16',
      tile: {
        clientId: '1', sourceX: 0, sourceY: 0, width: 16, height: 16, blockedColors: [], deletedPixels: [],
        animated: true, frameDuration: 120, frames: [{ ...frame, sourceX: 0 }, { ...frame, sourceX: 32, sourceY: 16, source: { imageId: api.data.sourceImages[0].id, x: 32, y: 16 } }],
      },
    }])
  })

  it('uploads original pixels and sends the settings of each frame', async () => {
    const { api, canvas, dialog } = await openTile({ tab: 'Animation', settings: { 1: { ...FRAMES, deletedPixels: ['1,1'] }, 2: { deletedPixels: ['3,2'] } } })
    await dialog.type('Frame duration (ms)', '300')
    expect(api.requests<TileUpload>(UPLOAD)).toMatchObject([{
      sourceImage: '/assets/40.png 0,0 16x16 | /assets/40.png 16,0 16x16',
      tile: { deletedPixels: ['1,1'], frames: [{ deletedPixels: ['1,1'] }, { deletedPixels: ['3,2'] }] },
    }])

    await dialog.close()
    await dialog.openImport('Outdoor')
    await dialog.selectTile([0, 0])
    await dialog.openTab('Animation')
    await dialog.selectFrame(2)
    expect(canvas.transparentOn(dialog.previewCanvas())).toEqual(['3,2'])
  })

  it('reports a failed upload', async () => {
    const { api, dialog } = await openTile({ tab: 'Animation' })
    api.when(UPLOAD, { status: 500 })
    await dialog.type('Frame duration (ms)', '300')
    expect(dialog.error()).toBe('Request failed.')
  })

  it('shows a saved animation after reopening, without its frames as tiles', async () => {
    const { dialog } = await openTile({ tab: 'Animation' })
    await dialog.click('Add frame')
    await dialog.clickSource([32, 16])
    await dialog.close()
    await dialog.openImport('Outdoor')
    expect(dialog.layout()).toEqual(['0,0 | 1,0'])
    await dialog.selectTile([0, 0])
    await dialog.openTab('Animation')
    expect(dialog.frames()).toEqual(['0,0', '4,0'])
  })

  it('moves the region of the selected frame', async () => {
    const { api, dialog, savedSettings } = await openTile({ tab: 'Animation' })
    await dialog.click('Add frame')
    await dialog.clickSource([32, 16])
    expect(dialog.preview()).toBe('tiles.png@32,16')
    await dialog.type('X', '36')
    expect(dialog.preview()).toBe('tiles.png@36,16')
    // The position is saved with the slot of the frame.
    expect(savedSettings('ground', 1)!.animationFrames).toEqual([{ tileId: 1, tileIndex: 0, x: 0, y: 0 }, { tileId: 5, tileIndex: 4, x: 0, y: 0 }])
    const moved = () => api.requests<TileUpload>(UPLOAD).at(-1)!.tile.frames!.map((frame) => frame.source)
    expect(moved()).toEqual([undefined, { imageId: api.data.sourceImages[0].id, x: 36, y: 16 }])

    await dialog.close()
    await dialog.openEdit('Outdoor')
    await dialog.selectTile([0, 0])
    await dialog.openTab('Animation')
    await dialog.selectFrame(2)
    expect(dialog.value('X')).toBe('36')
    await dialog.type('Y', '9')
    expect(moved()).toMatchObject([undefined, { x: 36, y: 9 }])
    expect(dialog.frames()).toEqual(['0,0', 'tiles.png@36,9'])
  })

  it('has no position for a frame without a known source image', async () => {
    const { dialog } = await openTile({ tab: 'Animation', settings: { 1: FRAMES } })
    await dialog.selectFrame(2)
    expect(dialog.hasControl('X')).toBe(false)
    expect(dialog.hasText(UNKNOWN_SOURCE)).toBe(true)
  })

  it('keeps each picture when another tile is assigned after a frame was added', async () => {
    const { dialog } = await openTile({ tab: 'Animation' })
    await dialog.click('Add frame')
    await dialog.clickSource([32, 16])
    await dialog.clickSource([48, 0])
    await dialog.addSelected()
    expect(dialog.frames()).toEqual(['0,0', 'tiles.png@32,16'])
    await dialog.resize('W', '3')
    await dialog.close()
    await dialog.openImport('Outdoor')
    expect(dialog.layout()[0]).toBe('0,0 | 1,0 | -')
    expect(dialog.layout()[1]).toBe('5,0 | - | -')
    await dialog.selectTile([0, 0])
    await dialog.openTab('Animation')
    expect(dialog.frames()).toEqual(['0,0', '4,0'])
  })

  it('uploads the pixels of the original image after another one was chosen', async () => {
    const { api, dialog } = await openTile()
    await dialog.clickSource([16, 0])
    await dialog.addSelected()
    await dialog.chooseFile(makePng('other.png'))
    expect(dialog.layout()[1]).toBe('tiles.png@16,0 | -')
    await dialog.selectTile([0, 1])
    await dialog.openTab('Animation')
    await dialog.click('Add frame')
    await dialog.clickSource([32, 0])
    const [other, tiles] = api.data.sourceImages
    const [upload] = api.requests<TileUpload>(`PUT /api/tilesets/${OUTDOOR_ID}/tiles/4/0`)
    expect(upload.sourceImage).toBeUndefined()
    expect(upload.tile.frames!.map((frame) => frame.source)).toEqual([{ imageId: tiles.id, x: 16, y: 0 }, { imageId: other.id, x: 32, y: 0 }])
    expect(dialog.frames()).toEqual(['tiles.png@16,0', 'other.png@32,0'])
  })

  it('changes the duration, which is at least 20 ms, and 120 ms for an empty field', async () => {
    const { api, dialog, savedSettings } = await openTile({ tab: 'Animation', settings: { 1: FRAMES } })
    for (const [value, duration] of [['300', 300], ['5', 20], ['', 120]] as const) {
      await dialog.type('Frame duration (ms)', value)
      expect(savedSettings('ground', 1)).toEqual({ ...FRAMES, animationFrameDuration: duration })
      expect(api.requests<TileUpload>(UPLOAD).at(-1)!.tile).toMatchObject({ frameDuration: duration })
    }
  })

  it('deletes a frame', async () => {
    const { api, dialog, savedSettings } = await openTile({ tab: 'Animation', settings: { 1: FRAMES } })
    await dialog.deleteFrame(2)
    expect(dialog.frames()).toEqual(['0,0'])
    expect(savedSettings('ground', 1)).toMatchObject({ animationFrames: [FRAMES.animationFrames[0]], animationFrameTileIds: [1] })
    expect(api.requests<TileUpload>(UPLOAD).at(-1)!.tile).toMatchObject({ animated: false, frames: null })
  })

  it('plays the frames', async () => {
    const { dialog, editor } = await openTile({ tab: 'Animation', settings: { 1: FRAMES } })
    await dialog.selectFrame(1)
    const start = dialog.preview()
    await dialog.startPreview()
    const shown = [dialog.preview()]
    await editor.wait(200)
    shown.push(dialog.preview())
    await editor.wait(200)
    shown.push(dialog.preview())
    expect(start).toBe('0,0')
    expect(shown).toEqual(['0,0', '1,0', '0,0'])
    await dialog.click('Stop preview')
    await editor.wait(200)
    expect(dialog.preview()).toBe('0,0')
  })
})

describe('image of the tileset after an upload', () => {
  const STATES = { isStateful: true, stateDefs: [{ id: 'on', name: 'On', sprite: { tileIndex: 3, x: 0, y: 0 }, collision: 'solid' }] }

  it.each(['changing an animation', 'assigning a tile', 'choosing a state sprite', 'moving a tile to another tileset'])('is used for the next upload after %s', async (action) => {
    const { api, dialog } = await openTile({ group: 'Objects', states: STATES })
    const image = () => api.data.tilesets.find((tileset) => tileset.id === OUTDOOR_ID)!.imageUrl
    const before = image()
    if (action === 'changing an animation') {
      await dialog.openTab('Animation')
      await dialog.click('Add frame')
      await dialog.clickSource([32, 0])
    } else if (action === 'assigning a tile') {
      await dialog.clickSource([32, 0])
      await dialog.addSelected()
    } else if (action === 'choosing a state sprite') {
      await dialog.openTab('States')
      await dialog.pickStateSprite(1)
      await dialog.clickSource([32, 0])
    } else {
      await dialog.openTileMenu([0, 0])
      await dialog.clickMenu('Move to tileset...')
      await dialog.clickMenu('Cave / Rocks (1x1)')
    }
    const current = image()
    expect(current).not.toBe(before)

    await dialog.selectGroup('Ground')
    await dialog.selectTile([1, 0])
    await dialog.openTab('Animation')
    await dialog.click('Add frame')
    await dialog.clickSource([48, 0])
    const [upload] = api.requests<TileUpload>(`PUT /api/tilesets/${OUTDOOR_ID}/tiles/1/0`)
    expect(upload.sourceImage).toBe(`${current} 16,0 16x16`)
  })
})
