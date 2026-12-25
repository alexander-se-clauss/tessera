// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makePng, pixelColor } from './harness/canvasStub'
import { makeTileGroup } from './harness/fixtures'
import { OUTDOOR_ID, PUT_GROUPS, setupTilesets } from './harness/tilesetDialog'

/** Replaces the pixels of the first tile. */
const UPLOAD = `PUT /api/tilesets/${OUTDOOR_ID}/tiles/0/0`
const UNKNOWN_SOURCE = 'The position cannot be changed, because the source image is not known.'
const NO_HITBOX = { offsetX: 0, offsetY: 0, width: 0, height: 0 }
const FULL_HITBOX = { offsetX: 0, offsetY: 0, width: 16, height: 16 }

type Tab = 'Pixels' | 'Collision' | 'Animation' | 'States'
type Dialog = Awaited<ReturnType<typeof setupTilesets>>['dialog']
type Source = { imageId: number; x: number; y: number }
type Upload = { sourceImage?: string; tile: { source?: Source; frames: Array<{ source?: Source }> | null } & Record<string, unknown> }

/** Opens "Outdoor" with the first tile of a group selected. */
async function openTile({ group = 'Ground', tab = 'Pixels' as Tab, settings = {} as Record<string, unknown>, states = {} as Record<string, unknown>, sparse = false, objectsWidth = 1 } = {}) {
  const app = await setupTilesets({
    outdoor: sparse ? { tileMap: { '0,0': {}, '2,0': {}, '3,0': {} } } : undefined,
    outdoorGroups: [
      makeTileGroup('ground', 'Ground', 'floor', 2, 1, ['0,0', '1,0'], { tileOverrides: settings }),
      makeTileGroup('walls', 'Walls', 'wall', 1, 1, ['2,0']),
      makeTileGroup('objects', 'Objects', 'object', objectsWidth, 1, ['3,0'], { tileOverrides: { 4: states } }),
    ],
  })
  await app.dialog.openImport('Outdoor')
  await app.dialog.chooseFile(makePng('tiles.png'))
  if (group !== 'Ground') await app.dialog.selectGroup(group)
  await app.dialog.selectTile([0, 0])
  if (tab !== 'Pixels') await app.dialog.openTab(tab)
  app.api.calls.length = 0
  return app
}

const maskWith = (isSolid: (x: number, y: number) => boolean) => (
  Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => isSolid(x, y)))
)

describe('selecting a tile', () => {
  it('shows its settings, and nothing for an empty cell', async () => {
    const { dialog } = await openTile()
    expect(dialog.tabs()).toEqual(['Pixels', 'Collision', 'Animation'])
    expect(dialog.preview()).toBe('0,0')
    await dialog.resize('W', '3')
    await dialog.selectTile([0, 0])
    await dialog.selectTile([2, 0])
    expect(dialog.hasText('Select a tile of the group to edit it.')).toBe(true)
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
    expect(dialog.tabs()).toEqual(['Pixels', 'Collision', 'Animation', 'States'])
  })
})

describe('collision', () => {
  it('starts with the collision of the group', async () => {
    const { dialog } = await openTile({ tab: 'Collision' })
    expect(dialog.value('Collision')).toBe('Non-solid')
    expect(dialog.isMarked([0, 0])).toBe(false)
    await dialog.selectGroup('Walls')
    await dialog.selectTile([0, 0])
    expect(dialog.value('Collision')).toBe('Solid')
    expect(dialog.isMarked([0, 0])).toBe(true)
  })

  it('changes a tile to solid and back, without uploading pixels', async () => {
    const { changes, dialog, savedSettings } = await openTile({ tab: 'Collision' })
    await dialog.choose('Collision', 'Solid')
    expect(savedSettings('ground', 1)).toEqual({ solid: true, hitbox: FULL_HITBOX })
    expect(dialog.isMarked([0, 0])).toBe(true)
    expect(dialog.hasSettings([0, 0])).toBe(true)
    await dialog.choose('Collision', 'Non-solid')
    expect(savedSettings('ground', 1)).toEqual({ solid: false, hitbox: NO_HITBOX })
    expect(changes()).toEqual([PUT_GROUPS, PUT_GROUPS])
  })

  it.each([
    ['Water', 'water', { offsetX: 0, offsetY: 12, width: 16, height: 4 }],
    ['Wall', 'wall', FULL_HITBOX],
  ])('changes the type to %s, which decides the hitbox of a solid tile', async (option, tileType, hitbox) => {
    const { dialog, savedGroup, savedSettings } = await openTile({ tab: 'Collision' })
    await dialog.choose('Type', option)
    expect(savedSettings('ground', 1)).toEqual({ tileType })
    expect(savedGroup('ground').type).toBe('floor')
    await dialog.choose('Collision', 'Solid')
    expect(savedSettings('ground', 1)).toEqual({ tileType, solid: true, hitbox })
  })

  it('paints a rectangle on an empty mask, and erases starting from a solid pixel', async () => {
    const { dialog, savedSettings } = await openTile({ tab: 'Collision' })
    await dialog.choose('Collision', 'Custom')
    expect(savedSettings('ground', 1)).toEqual({ solid: false, collisionMask: maskWith(() => false), hitbox: NO_HITBOX })
    expect(dialog.value('Preset')).toBe('Custom')

    await dialog.paintMask([4, 5], [6, 5], [6, 8])
    expect(savedSettings('ground', 1)).toEqual({
      solid: true,
      collisionMask: maskWith((x, y) => x >= 4 && x <= 6 && y >= 5 && y <= 8),
      hitbox: { offsetX: 4, offsetY: 5, width: 3, height: 4 },
    })
    expect([dialog.isMarked([5, 7]), dialog.isMarked([7, 7])]).toEqual([true, false])

    await dialog.paintMask([6, 8], [4, 8])
    expect(savedSettings('ground', 1)).toMatchObject({ hitbox: { offsetX: 4, offsetY: 5, width: 3, height: 3 } })
  })

  it('keeps pixels painted on the way when the pointer moves back', async () => {
    const { dialog, savedSettings } = await openTile({ tab: 'Collision' })
    await dialog.choose('Collision', 'Custom')
    await dialog.paintMask([0, 0], [3, 0], [1, 0])
    expect(savedSettings('ground', 1)).toMatchObject({ hitbox: { offsetX: 0, offsetY: 0, width: 4, height: 1 } })
  })

  it('does not paint unless the collision is custom', async () => {
    const { changes, dialog } = await openTile({ tab: 'Collision' })
    await dialog.paintMask([4, 5], [6, 5])
    expect(changes()).toEqual([])
  })

  it.each<[string, (x: number, y: number) => boolean, number[]]>([
    ['Full', () => true, [0, 0, 16, 16]],
    ['Top half', (_x, y) => y < 8, [0, 0, 16, 8]],
    ['Bottom half', (_x, y) => y >= 8, [0, 8, 16, 8]],
    ['Left half', (x) => x < 8, [0, 0, 8, 16]],
    ['Right half', (x) => x >= 8, [8, 0, 8, 16]],
    ['Center block', (x, y) => x >= 2 && x < 14 && y >= 2 && y < 14, [2, 2, 12, 12]],
    ['Corner top left', (x, y) => x < 8 && y < 8, [0, 0, 8, 8]],
    ['Corner top right', (x, y) => x >= 8 && y < 8, [8, 0, 8, 8]],
    ['Corner bottom left', (x, y) => x < 8 && y >= 8, [0, 8, 8, 8]],
    ['Corner bottom right', (x, y) => x >= 8 && y >= 8, [8, 8, 8, 8]],
    ['Without top left corner', (x, y) => x >= 8 || y >= 8, [0, 0, 16, 16]],
    ['Without top right corner', (x, y) => x < 8 || y >= 8, [0, 0, 16, 16]],
    ['Without bottom left corner', (x, y) => x >= 8 || y < 8, [0, 0, 16, 16]],
    ['Without bottom right corner', (x, y) => x < 8 || y < 8, [0, 0, 16, 16]],
  ])('applies the preset "%s" and recognizes it later', async (preset, isSolid, [offsetX, offsetY, width, height]) => {
    const { dialog, savedSettings } = await openTile({ tab: 'Collision' })
    await dialog.choose('Collision', 'Custom')
    await dialog.choose('Preset', preset)
    expect(savedSettings('ground', 1)).toEqual({ solid: true, collisionMask: maskWith(isSolid), hitbox: { offsetX, offsetY, width, height } })

    await dialog.selectTile([1, 0])
    await dialog.selectTile([0, 0])
    expect(dialog.value('Collision')).toBe('Custom')
    expect(dialog.value('Preset')).toBe(preset)
  })

  it.each([
    ['smaller', [[true]]],
    ['larger', Array.from({ length: 20 }, (_, y) => Array.from({ length: 20 }, (_, x) => x === y && (x === 0 || x === 18)))],
  ])('reads a saved mask that is %s than 16x16, and spans the hitbox over separate parts', async (_name, collisionMask) => {
    const { dialog, savedSettings } = await openTile({ tab: 'Collision', settings: { 1: { solid: true, collisionMask } } })
    expect(dialog.value('Collision')).toBe('Custom')
    expect([dialog.isMarked([0, 0]), dialog.isMarked([15, 15])]).toEqual([true, false])
    await dialog.paintMask([14, 12])
    expect(savedSettings('ground', 1)).toEqual({
      solid: true,
      collisionMask: maskWith((x, y) => (x === 0 && y === 0) || (x === 14 && y === 12)),
      hitbox: { offsetX: 0, offsetY: 0, width: 15, height: 13 },
    })
  })

  it('clears the mask with the preset "Custom"', async () => {
    const { dialog, savedSettings } = await openTile({ tab: 'Collision' })
    await dialog.choose('Collision', 'Custom')
    await dialog.choose('Preset', 'Full')
    await dialog.choose('Preset', 'Custom')
    expect(savedSettings('ground', 1)).toEqual({ solid: false, collisionMask: maskWith(() => false), hitbox: NO_HITBOX })
  })

  it('turns an object into a door, which is always solid', async () => {
    const { dialog, savedSettings } = await openTile({ group: 'Objects', tab: 'Collision' })
    expect(dialog.value('Kind')).toBe('Object')
    await dialog.choose('Collision', 'Non-solid')
    await dialog.choose('Kind', 'Door')
    expect(savedSettings('objects', 4)).toEqual({ objectKind: 'door', objectCategory: 'interactive', solid: true, hitbox: NO_HITBOX })
    expect(dialog.hasText('Define the states of the door, such as "Closed" and "Open", in the States tab.')).toBe(true)
    await dialog.choose('Kind', 'Object')
    expect(savedSettings('objects', 4)).toEqual({ objectKind: 'object', objectCategory: 'interactive', solid: true, hitbox: NO_HITBOX })
  })

  it('has a smaller hitbox for solid objects', async () => {
    const { dialog, savedSettings } = await openTile({ group: 'Objects', tab: 'Collision' })
    await dialog.choose('Collision', 'Non-solid')
    await dialog.choose('Collision', 'Solid')
    expect(savedSettings('objects', 4)).toMatchObject({ hitbox: { offsetX: 2, offsetY: 6, width: 12, height: 10 } })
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
    expect(api.requests<Upload>(`PUT /api/tilesets/${OUTDOOR_ID}/tiles/4/0`).map(({ sourceImage, tile }) => [sourceImage, tile.source])).toEqual([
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
    expect(api.requests<Upload>(`PUT /api/tilesets/${OUTDOOR_ID}/tiles/4/0`).map(({ tile }) => tile.source)).toMatchObject([{ x: 48, y: 0 }])
    await dialog.leave('X')
    expect(dialog.value('X')).toBe('48')
  })

  it('explains why a tile without a known source image has no position', async () => {
    const { dialog } = await openTile()
    expect(['X', 'Y'].map(dialog.hasControl)).toEqual([false, false])
    expect(dialog.hasText(UNKNOWN_SOURCE)).toBe(true)
  })
})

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
    expect(api.requests<Upload>(UPLOAD)).toMatchObject([{
      sourceImage: '/assets/40.png 0,0 16x16 | /assets/40.png 16,0 16x16',
      tile: { deletedPixels: ['1,1'], frames: [{ deletedPixels: ['1,1'] }, { deletedPixels: ['3,2'] }] },
    }])

    await dialog.close()
    await dialog.openImport('Outdoor')
    await dialog.selectTile([0, 0])
    await dialog.openTab('Animation')
    await dialog.selectFrame(2)
    const frame = [...document.querySelectorAll<HTMLCanvasElement>('[role="dialog"] .MuiTabs-root + * canvas')][0]
    expect(canvas.transparentOn(frame)).toEqual(['3,2'])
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
    const moved = () => api.requests<Upload>(UPLOAD).at(-1)!.tile.frames!.map((frame) => frame.source)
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
    const [upload] = api.requests<Upload>(`PUT /api/tilesets/${OUTDOOR_ID}/tiles/4/0`)
    expect(upload.sourceImage).toBeUndefined()
    expect(upload.tile.frames!.map((frame) => frame.source)).toEqual([{ imageId: tiles.id, x: 16, y: 0 }, { imageId: other.id, x: 32, y: 0 }])
    expect(dialog.frames()).toEqual(['tiles.png@16,0', 'other.png@32,0'])
  })

  it.each([['300', 300], ['5', 20], ['', 120]])('changes the duration to "%s"', async (value, duration) => {
    const { api, dialog, savedSettings } = await openTile({ tab: 'Animation', settings: { 1: FRAMES } })
    await dialog.type('Frame duration (ms)', value)
    expect(savedSettings('ground', 1)).toEqual({ ...FRAMES, animationFrameDuration: duration })
    expect(api.requests<Upload>(UPLOAD).at(-1)!.tile).toMatchObject({ frameDuration: duration })
  })

  it('deletes a frame', async () => {
    const { api, dialog, savedSettings } = await openTile({ tab: 'Animation', settings: { 1: FRAMES } })
    await dialog.deleteFrame(2)
    expect(dialog.frames()).toEqual(['0,0'])
    expect(savedSettings('ground', 1)).toMatchObject({ animationFrames: [FRAMES.animationFrames[0]], animationFrameTileIds: [1] })
    expect(api.requests<Upload>(UPLOAD).at(-1)!.tile).toMatchObject({ animated: false, frames: null })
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

describe('object states', () => {
  const CLOSED = { id: 'closed', name: 'Closed', sprite: { tileIndex: 3, x: 0, y: 0 }, collision: 'solid' }
  const OPEN = { id: 'open', name: 'Open', sprite: { tileIndex: 0, x: 0, y: 0 }, collision: 'passable' }
  const TRANSITION = { id: 'unlock', fromStateId: 'closed', toStateId: 'open' }
  const openStates = (states: Record<string, unknown> = { isStateful: true, stateDefs: [CLOSED, OPEN], stateTransitions: [TRANSITION] }) => (
    openTile({ group: 'Objects', tab: 'States', states })
  )

  it('starts with a default state when states are turned on', async () => {
    const { dialog, savedSettings } = await openStates({})
    expect(dialog.states()).toEqual([])
    await dialog.toggleStateful()
    expect(dialog.states()).toEqual(['Default 3,0 Solid'])
    expect(dialog.hasText('No transitions defined.')).toBe(true)
    expect(dialog.canAddTransition()).toBe(false)
    expect(savedSettings('objects', 4)).toMatchObject({
      isStateful: true,
      stateDefs: [{ id: expect.stringMatching(/^state-/), name: 'Default', sprite: { tileIndex: 3, x: 0, y: 0 }, collision: 'solid' }],
    })
  })

  it('keeps the states when they are turned off', async () => {
    const { dialog, savedSettings } = await openStates()
    await dialog.toggleStateful()
    expect(dialog.states()).toEqual([])
    expect(savedSettings('objects', 4)).toMatchObject({ isStateful: false, stateDefs: [CLOSED, OPEN] })
  })

  it('belong to one tile of the group', async () => {
    const { dialog, savedSettings } = await openStates()
    await dialog.resize('W', '2')
    await dialog.clickSource([32, 0])
    await dialog.addSelected()
    await dialog.selectTile([1, 0])
    await dialog.openTab('States')
    expect(dialog.states()).toEqual([])
    await dialog.toggleStateful()
    await dialog.typeInState(1, 'name', 'Lit')
    expect(dialog.states()).toHaveLength(1)
    await dialog.selectTile([0, 0])
    await dialog.openTab('States')
    expect(dialog.states()).toEqual(['Closed 3,0 Solid', 'Open 0,0 Passable'])
    expect(savedSettings('objects', 4)).toMatchObject({ stateDefs: [CLOSED, OPEN], stateTransitions: [TRANSITION] })
  })

  it('keeps the input and shows the message when a used state cannot be removed', async () => {
    const { api, dialog } = await openStates()
    const message = 'Removed states of object type "Gate" are still used on these maps: Cave. Choose another state for these objects first.'
    api.when(PUT_GROUPS, { status: 409, body: { message } })
    await dialog.click('Delete state')
    expect(dialog.hasText(`Could not save the tileset. ${message}`)).toBe(true)
    expect(dialog.states()).toEqual(['Closed 3,0 Solid'])
  })

  it('adds a state without a sprite', async () => {
    const { dialog, savedSettings } = await openStates()
    await dialog.addState()
    expect(dialog.states()).toEqual(['Closed 3,0 Solid', 'Open 0,0 Passable', 'State 3 - Solid'])
    expect(savedSettings('objects', 4)?.stateDefs).toEqual([CLOSED, OPEN, { id: expect.any(String), name: 'State 3', sprite: { tileIndex: -1, x: 0, y: 0 }, collision: 'solid' }])
  })

  it('makes the object absent in a state and brings its sprite back', async () => {
    const { dialog, savedSettings } = await openStates()
    await dialog.pickStateSprite(2)
    await dialog.toggleAbsent(2)
    expect(dialog.states()).toEqual(['Closed 3,0 Solid', 'Open absent'])
    expect(dialog.hasText('Cancel (Esc)')).toBe(false)
    expect(savedSettings('objects', 4)?.stateDefs).toEqual([CLOSED, { ...OPEN, absent: true }])
    await dialog.toggleAbsent(2)
    expect(savedSettings('objects', 4)?.stateDefs).toEqual([CLOSED, OPEN])
    expect(dialog.states()[1]).toBe('Open 0,0 Passable')
  })

  it('changes the name and the collision of a state', async () => {
    const { dialog, savedSettings } = await openStates()
    await dialog.typeInState(2, 'name', 'Ajar')
    await dialog.chooseStateCollision(2, 'Solid')
    expect(savedSettings('objects', 4)?.stateDefs).toEqual([CLOSED, { ...OPEN, name: 'Ajar', collision: 'solid' }])
    expect(dialog.states()[1]).toBe('Ajar 0,0 Solid')
    expect(dialog.hasText(UNKNOWN_SOURCE)).toBe(true)
  })

  it('moves a state sprite on its source image, also after reopening', async () => {
    const { api, dialog } = await openStates()
    await dialog.pickStateSprite(2)
    await dialog.clickSource([32, 0])
    expect(dialog.states()[1]).toBe('Open 4,0 @32,0 Passable')
    await dialog.typeInState(2, 'x', '30')
    expect(dialog.states()[1]).toBe('Open tiles.png@30,0 @30,0 Passable')

    await dialog.close()
    await dialog.openEdit('Outdoor')
    await dialog.selectGroup('Objects')
    await dialog.selectTile([0, 0])
    await dialog.openTab('States')
    expect(dialog.states()[1]).toBe('Open 4,0 @30,0 Passable')
    await dialog.typeInState(2, 'y', '7')
    expect(api.requests<Upload>(`PUT /api/tilesets/${OUTDOOR_ID}/tiles/4/0`).map(({ tile }) => tile.source)).toMatchObject([{ x: 30, y: 0 }, { x: 30, y: 7 }])
  })

  const addSprite = `POST /api/tilesets/${OUTDOOR_ID}/tiles`

  it('saves the allocated sprite slot in a sparse sheet and shows it after reopening', async () => {
    const { api, changes, dialog, savedSettings } = await openTile({
      group: 'Objects', tab: 'States', sparse: true, states: { isStateful: true, stateDefs: [CLOSED, OPEN] },
    })
    const sheet = api.data.tilesets.find((tileset) => tileset.id === OUTDOOR_ID)!
    await dialog.pickStateSprite(2)
    await dialog.clickSource([48, 0])
    expect(changes()).toEqual([addSprite, PUT_GROUPS])
    expect(api.requests(addSprite)).toMatchObject([{ tiles: [{ source: { imageId: api.data.sourceImages[0].id, x: 48, y: 0 }, width: 16, height: 16 }] }])
    expect(sheet.tileMap).toHaveProperty('1,0')
    expect(savedSettings('objects', 4)?.stateDefs).toEqual([CLOSED, { ...OPEN, sprite: { tileIndex: 1, x: 0, y: 0 } }])
    await dialog.close()
    await dialog.openImport('Outdoor')
    await dialog.selectGroup('Objects')
    await dialog.selectTile([0, 0])
    await dialog.openTab('States')
    expect(dialog.states()[1]).toBe('Open 1,0 @48,0 Passable')
  })

  it('keeps the previous sprite and reports a failed upload', async () => {
    const { api, changes, dialog } = await openStates()
    api.when(addSprite, { status: 500 })
    await dialog.pickStateSprite(2)
    await dialog.clickSource([48, 0])
    expect(changes()).toEqual([addSprite])
    expect(dialog.error()).toBeTruthy()
    expect(dialog.states()[1]).toBe('Open 0,0 Passable')
  })

  it('deletes a state with its transitions, but not the default state', async () => {
    const { changes, dialog, savedSettings } = await openStates()
    await dialog.click('Delete state')
    expect(dialog.states()).toEqual(['Closed 3,0 Solid'])
    expect(savedSettings('objects', 4)).toMatchObject({ stateDefs: [CLOSED], stateTransitions: [] })
    expect(changes()).toEqual([PUT_GROUPS])
    expect(() => dialog.isEnabled('Delete state')).toThrow('Not found')
  })

  it('adds, changes and deletes transitions', async () => {
    const { dialog, savedSettings } = await openStates()
    expect(['From', 'To'].map((label) => dialog.value(label))).toEqual(['Closed', 'Open'])
    // What starts a transition is set for each placed object.
    expect(['Condition', 'Required item', 'Item ID', 'Use up'].filter(dialog.hasText)).toEqual([])
    await dialog.addTransition()
    await dialog.choose('From', 'Open', 1)
    await dialog.choose('To', 'Closed', 1)
    expect(savedSettings('objects', 4)?.stateTransitions).toEqual([
      TRANSITION,
      { id: expect.stringMatching(/^tr-/), fromStateId: 'open', toStateId: 'closed' },
    ])
    await dialog.deleteTransition(1)
    expect(savedSettings('objects', 4)?.stateTransitions).toMatchObject([{ fromStateId: 'open' }])
  })
})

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

    it('ignores a click on an empty cell', async () => {
      const app = await startPicker(kind, 2)
      await app.dialog.selectTile([1, 0])
      expect(app.dialog.hasText(HINT)).toBe(true)
      expect(app.changes()).toEqual([])
    })

    it('ends with a click on the group of the tile, which shows its settings', async () => {
      const app = await startPicker(kind)
      await app.dialog.selectGroup('Ground')
      await app.dialog.click('Back to the group')
      expect(app.dialog.selectedGroup()).toBe('Objects')
      expect([app.dialog.value('Name'), app.dialog.tabs()]).toEqual(['Objects', []])
      await expectNormalClick(app)
    })

    it('uses the tile of the grid below the pointer', async () => {
      const app = await startPicker(kind)
      await app.dialog.clickSource([20, 20])
      expect(kind === 'frame' ? app.dialog.frames()[1] : app.dialog.states()[1]).toContain('16,16')
    })

    it('ends when its tile is removed', async () => {
      const app = await startPicker(kind)
      await app.dialog.removeTile([0, 0])
      await expectNormalClick(app, 1)
    })

    it('ends when another tab is opened', async () => {
      const app = await startPicker(kind)
      await app.dialog.openTab('Pixels')
      await expectNormalClick(app)
    })

    it('ends when another tileset is chosen', async () => {
      const app = await startPicker(kind)
      await app.dialog.selectTileset('Cave')
      await expectNormalClick(app)
    })

    it('ends when another image is chosen', async () => {
      const app = await startPicker(kind)
      await app.dialog.chooseFile(makePng('other.png'))
      await expectNormalClick(app)
    })

    it('ends when the dialog is closed', async () => {
      const app = await startPicker(kind)
      await app.dialog.close()
      await app.dialog.openImport('Outdoor')
      await app.dialog.chooseFile(makePng('tiles.png'))
      await expectNormalClick(app)
    })

    it('is cancelled with Escape, which does not close the dialog', async () => {
      const closeHint = () => document.querySelector('[role="dialog"] button[aria-label="Close"]')!.getAttribute('title')
      const app = await startPicker(kind)
      expect(closeHint()).toBe('Close')
      await app.dialog.pressEscape()
      expect(closeHint()).toBe('Close (Esc)')
      expect(app.editor.openDialogs()).toEqual(['Import tiles'])
      await expectNormalClick(app)
      await app.dialog.pressEscape()
      await app.editor.wait(1000)
      expect(app.editor.openDialogs()).toEqual([])
    })

    it('is cancelled with a second click on the button', async () => {
      const app = await startPicker(kind)
      await app.toggle()
      await expectNormalClick(app)
    })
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
    const [upload] = api.requests<Upload>(`PUT /api/tilesets/${OUTDOOR_ID}/tiles/1/0`)
    expect(upload.sourceImage).toBe(`${current} 16,0 16x16`)
  })
})
