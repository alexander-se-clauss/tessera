// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { pixelColor } from './harness/canvasStub'
import { openTile, OUTDOOR_ID, PUT_GROUPS, setupTilesets, UNKNOWN_SOURCE, type TileUpload } from './harness/tilesetDialog'

type Dialog = Awaited<ReturnType<typeof openTile>>['dialog']

describe('selecting a tile', () => {
  it('shows its settings, and nothing for an empty cell', async () => {
    const { dialog } = await openTile()
    expect(dialog.tabs()).toEqual(['Pixels', 'Collision', 'Animation'])
    expect(dialog.preview()).toBe('0,0')
    await dialog.resize('W', '3')
    await dialog.selectTile([0, 0])
    await dialog.selectTile([2, 0])
    expect([dialog.tabs(), dialog.hasText('Group settings')]).toEqual([[], true])
  })

  it.each([
    ['a click on the name of the group', (dialog) => dialog.click('Back to the group'), 'Ground'],
    ['a click on an empty cell', (dialog) => dialog.selectTile([1, 0]), 'Ground'],
    ['choosing another group', (dialog) => dialog.selectGroup('Walls'), 'Walls'],
    ['removing the tile', (dialog) => dialog.removeTile([0, 0]), 'Ground'],
  ] satisfies Array<[string, (dialog: Dialog) => Promise<void>, string]>)('shows either the group or the tile, and the group after %s', async (_, leave, group) => {
    const { dialog } = await openTile()
    await dialog.removeTile([1, 0])
    await dialog.openTab('Collision')
    expect([dialog.hasControl('Name'), dialog.hasControl('W'), dialog.tabs().length]).toEqual([false, false, 3])
    await leave(dialog)
    expect([dialog.value('Name'), dialog.tabs()]).toEqual([group, []])
    if (group === 'Ground' && dialog.layout()[0].startsWith('0,0')) {
      // The chosen tab stays.
      await dialog.selectTile([0, 0])
      expect(dialog.selectedTab()).toBe('Collision')
    }
  })

  it('shows the next group after the group was deleted', async () => {
    const { dialog } = await openTile()
    await dialog.click('Back to the group')
    await dialog.click('Delete group')
    expect([dialog.value('Name'), dialog.tabs()]).toEqual(['Walls', []])
  })

  it('has states only in object groups', async () => {
    const { dialog } = await openTile({ group: 'Objects' })
    expect(dialog.tabs()).toEqual(['Pixels', 'Collision', 'Animation', 'States', 'Reactions'])
  })
})

describe('pixels', () => {
  it('deletes a pixel with one request and does not change the image', async () => {
    const { changes, dialog, savedSettings } = await openTile()
    await dialog.clickPixel([3, 2])
    expect(dialog.isMarked([3, 2])).toBe(true)
    expect(savedSettings('ground', 1)).toEqual({ deletedPixels: ['3,2'] })
    expect(changes()).toEqual([PUT_GROUPS])
  })

  it('shows the tile without the deleted pixels', async () => {
    const { canvas, dialog } = await openTile()
    await dialog.clickPixel([3, 2])
    await dialog.clickPixel([4, 2])
    expect(canvas.transparentOn(dialog.layoutTile([0, 0]))).toEqual(['3,2', '4,2'])
  })

  it('blocks the color of a pixel, and allows it again', async () => {
    const { api, canvas, changes, dialog, savedSettings } = await openTile()
    expect(dialog.hasText('No blocked colors.')).toBe(true)
    await dialog.click('Block color')
    await dialog.clickPixel([5, 6])
    expect(dialog.blockedColors()).toEqual([pixelColor(5, 6)])
    expect(savedSettings('ground', 1)).toEqual({ blockedColors: [pixelColor(5, 6)] })
    expect(canvas.transparentOn(dialog.layoutTile([0, 0]))).toEqual(['5,6'])

    await dialog.clickPixel([5, 6])
    expect(api.requests(PUT_GROUPS)).toHaveLength(1)

    await dialog.clickText(pixelColor(5, 6))
    expect(dialog.blockedColors()).toEqual([])
    expect(savedSettings('ground', 1)).toEqual({ blockedColors: [] })
    expect(canvas.transparentOn(dialog.layoutTile([0, 0]))).toEqual([])
    expect(changes()).toEqual([PUT_GROUPS, PUT_GROUPS])
  })

  it('brings a deleted pixel back', async () => {
    const { canvas, changes, dialog, savedSettings } = await openTile()
    await dialog.clickPixel([3, 2])
    await dialog.clickPixel([3, 2])
    expect(dialog.isMarked([3, 2])).toBe(false)
    expect(savedSettings('ground', 1)).toEqual({ deletedPixels: [] })
    expect(canvas.transparentOn(dialog.layoutTile([0, 0]))).toEqual([])
    expect(changes()).toEqual([PUT_GROUPS, PUT_GROUPS])
  })

  it('brings pixels and colors back after the tileset was opened again', async () => {
    const { api, canvas, changes, dialog } = await openTile()
    const slot = () => api.data.tilesets.find((tileset) => tileset.id === OUTDOOR_ID)!.tileMap!['0,0']
    const reopen = async () => {
      await dialog.close()
      await dialog.openImport('Outdoor')
      await dialog.selectTile([0, 0])
    }
    await dialog.clickPixel([3, 2])
    await dialog.click('Block color')
    await dialog.clickPixel([5, 6])
    expect(slot()).toMatchObject({ deletedPixels: ['3,2'], blockedColors: [pixelColor(5, 6)] })

    api.calls.length = 0
    await reopen()
    expect(changes()).toEqual([])
    expect(canvas.transparentOn(dialog.layoutTile([0, 0]))).toEqual(['3,2', '5,6'])

    await dialog.clickText(pixelColor(5, 6))
    await dialog.click('Delete pixel')
    await dialog.clickPixel([3, 2])
    await reopen()
    expect(slot()).toEqual({ animated: false })
    expect(canvas.transparentOn(dialog.layoutTile([0, 0]))).toEqual([])
    expect(changes()).toEqual([PUT_GROUPS, PUT_GROUPS])
  })

  it('shows the settings that are stored with the slot, for example of a moved tile', async () => {
    const app = await setupTilesets({ outdoor: { tileMap: { '0,0': { deletedPixels: ['3,2'] }, '1,0': {}, '2,0': {}, '3,0': {} } } })
    await app.dialog.openImport('Outdoor')
    await app.dialog.selectTile([0, 0])
    expect(app.dialog.isMarked([3, 2])).toBe(true)
    await app.dialog.clickPixel([4, 2])
    expect(app.savedSettings('ground', 1)).toMatchObject({ deletedPixels: ['3,2', '4,2'] })
  })

  it('assigns a region with its original pixels', async () => {
    const { api, dialog } = await openTile()
    await dialog.clickSource([16, 0])
    await dialog.addSelected()
    await dialog.selectTile([0, 1])
    await dialog.clickPixel([3, 2])
    expect(api.data.tilesets.find((tileset) => tileset.id === OUTDOOR_ID)!.tileMap!['4,0']).toMatchObject({ deletedPixels: ['3,2'] })
    expect(api.requests(`PUT /api/tilesets/${OUTDOOR_ID}/tiles/4/0`)).toEqual([])
  })

  it('reports a pixel that could not be saved', async () => {
    const { api, dialog } = await openTile()
    api.when(PUT_GROUPS, { status: 500 })
    await dialog.clickPixel([3, 2])
    expect(dialog.hasText('Could not save the tileset. Check your connection and try again.')).toBe(true)
    expect(dialog.isMarked([3, 2])).toBe(true)
  })

  it('moves a tile on its source image, before and after reopening', async () => {
    const { api, dialog, savedGroups, savedSettings } = await openTile()
    await dialog.clickSource([16, 0])
    await dialog.addSelected()
    await dialog.selectTile([0, 1])
    await dialog.clickPixel([3, 2])
    expect([dialog.value('X'), dialog.value('Y')]).toEqual(['16', '0'])
    await dialog.type('X', '20')
    expect(dialog.preview()).toBe('tiles.png@20,0')
    const slot = () => api.data.tilesets.find((tileset) => tileset.id === OUTDOOR_ID)!.tileMap!['4,0']
    const image = api.data.sourceImages[0]
    expect(slot()).toMatchObject({ deletedPixels: ['3,2'], source: { imageId: image.id, x: 20, y: 0, width: 16, height: 16 } })

    await dialog.close()
    await dialog.openEdit('Outdoor')
    await dialog.selectTile([0, 1])
    await dialog.openTab('Pixels')
    expect([dialog.value('X'), dialog.value('Y')]).toEqual(['20', '0'])
    await dialog.type('Y', '3')
    expect(dialog.preview()).toBe('tiles.png@20,3')
    // The pixels are not uploaded, because the server has the image.
    expect(api.requests<TileUpload>(`PUT /api/tilesets/${OUTDOOR_ID}/tiles/4/0`).map(({ sourceImage, tile }) => [sourceImage, tile.source])).toEqual([
      [undefined, { imageId: image.id, x: 20, y: 0 }],
      [undefined, { imageId: image.id, x: 20, y: 3 }],
    ])
    expect(slot()).toMatchObject({ deletedPixels: ['3,2'], source: { x: 20, y: 3 } })
    expect(savedGroups()[0]).toBe('Ground floor 2x2: 0,0>0,0 1,0>1,0 4,0>0,1')
    expect(savedSettings('ground', 5)).toMatchObject({ deletedPixels: ['3,2'] })
  })

  it('keeps a tile inside of its source image', async () => {
    const { api, dialog } = await openTile()
    await dialog.clickSource([16, 0])
    await dialog.addSelected()
    await dialog.selectTile([0, 1])
    await dialog.type('X', '500')
    await dialog.type('Y', '-2')
    expect([dialog.value('X'), dialog.value('Y')]).toEqual(['48', '0'])
    await dialog.type('X', '')
    expect(api.requests<TileUpload>(`PUT /api/tilesets/${OUTDOOR_ID}/tiles/4/0`).map(({ tile }) => tile.source)).toMatchObject([{ x: 48, y: 0 }])
    await dialog.leave('X')
    expect(dialog.value('X')).toBe('48')
  })

  it('explains why a tile without a known source image has no position', async () => {
    const { dialog } = await openTile()
    expect(['X', 'Y'].map(dialog.hasControl)).toEqual([false, false])
    expect(dialog.hasText(UNKNOWN_SOURCE)).toBe(true)
  })
})

describe('switching tabs and tiles', () => {
  const FRAMES = {
    animationFrames: [{ tileId: 1, tileIndex: 0, x: 0, y: 0 }, { tileId: 2, tileIndex: 1, x: 0, y: 0 }],
    animationFrameTileIds: [1, 2],
  }

  it('keeps the pixel mode', async () => {
    const { dialog, savedSettings } = await openTile()
    await dialog.click('Block color')
    await dialog.openTab('Collision')
    await dialog.selectTile([1, 0])
    await dialog.openTab('Pixels')
    await dialog.clickPixel([5, 6])
    expect(savedSettings('ground', 2)).toEqual({ blockedColors: [pixelColor(5, 6)] })
  })

  it('keeps the selected frame, and selects a new one', async () => {
    const { dialog } = await openTile({ tab: 'Animation', settings: { 1: FRAMES } })
    expect(dialog.preview()).toBe('1,0')
    await dialog.selectFrame(1)
    await dialog.openTab('Pixels')
    await dialog.openTab('Animation')
    expect(dialog.preview()).toBe('0,0')
    await dialog.click('Add frame')
    await dialog.clickSource([32, 16])
    expect(dialog.preview()).toBe('tiles.png@32,16')
  })

  it('keeps playing the animation', async () => {
    const { dialog } = await openTile({ tab: 'Animation', settings: { 1: FRAMES } })
    await dialog.startPreview()
    await dialog.openTab('Collision')
    await dialog.openTab('Animation')
    expect(dialog.isEnabled('Stop preview')).toBe(true)
  })

  it('stops playing when a frame is deleted', async () => {
    const { dialog } = await openTile({ tab: 'Animation', settings: { 1: FRAMES } })
    await dialog.startPreview()
    await dialog.deleteFrame(2)
    expect(dialog.isEnabled('Preview animation')).toBe(true)
    expect(dialog.preview()).toBe('0,0')
  })

  it('shows the tab "Pixels" for a tile without states after the tab "States" was open', async () => {
    const { dialog } = await openTile({ group: 'Objects', tab: 'States' })
    await dialog.selectGroup('Ground')
    await dialog.selectTile([0, 0])
    expect(dialog.tabs()).toEqual(['Pixels', 'Collision', 'Animation'])
    expect(dialog.selectedTab()).toBe('Pixels')
    await dialog.clickPixel([3, 4])
    expect(dialog.isMarked([3, 4])).toBe(true)
  })

  it('opens "States" again when going back to a tile with states', async () => {
    const { dialog } = await openTile({ group: 'Objects', tab: 'States' })
    await dialog.selectGroup('Ground')
    await dialog.selectTile([0, 0])
    await dialog.selectGroup('Objects')
    await dialog.selectTile([0, 0])
    expect(dialog.selectedTab()).toBe('States')
  })
})
