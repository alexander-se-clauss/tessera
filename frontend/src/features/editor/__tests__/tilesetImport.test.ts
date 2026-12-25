// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { makePng } from './harness/canvasStub'
import { makeSourceImage, makeTileGroup, PROJECT_ID } from './harness/fixtures'
import { clearActiveTileset, setActiveTilesetId } from '../model/editorSlice'
import { CAVE_ID, OUTDOOR_ID, PUT_GROUPS, setupTilesets } from './harness/tilesetDialog'

const TILES = makePng('tiles.png')
const ASSIGN = `POST /api/tilesets/${OUTDOOR_ID}/groups/ground/tiles`
const STORE_IMAGE = `POST /api/projects/${PROJECT_ID}/source-images`
const NO_IMAGES = 'No images yet. Upload a PNG to cut tiles from it.'
const NO_PNG = 'The uploaded file is not a valid PNG image.'
const MOVE = `POST /api/tilesets/${OUTDOOR_ID}/groups/ground/tiles/0/0/move`

type Options = Parameters<typeof setupTilesets>[0]

async function openImport(options?: Options, tileset: string | undefined = 'Outdoor') {
  const app = await setupTilesets(options)
  await app.dialog.openImport(tileset)
  app.api.calls.length = 0
  return app
}

async function openWithImage(options?: Options) {
  const app = await openImport(options)
  await app.dialog.chooseFile(TILES)
  return app
}

/** Closes the dialog and opens the tileset again. */
async function reopen({ dialog }: Pick<Awaited<ReturnType<typeof openImport>>, 'dialog'>, tileset = 'Outdoor') {
  await dialog.close()
  await dialog.openImport(tileset)
}

describe('source image', () => {
  it('starts without an image, and without a tileset if none is active', async () => {
    const { dialog, store } = await setupTilesets()
    await act(async () => { store.dispatch(clearActiveTileset()) })
    await dialog.openImport()
    expect(dialog.hasText(NO_IMAGES)).toBe(true)
    expect(dialog.hasText('Select a tileset to edit.')).toBe(true)
  })

  it('shows the image and selects a region of one tile at any pixel', async () => {
    const { changes, dialog } = await openWithImage()
    expect(dialog.hasText('tiles.png')).toBe(true)
    await dialog.click('Snap to grid')
    await dialog.hoverSource([20, 3])
    expect(dialog.hoveredRegion()).toBe('20,3 16x16')
    await dialog.clickSource([20, 3])
    expect(dialog.selectedRegions()).toEqual(['20,3 16x16'])
    expect(changes()).toEqual([])
  })

  it('selects the tile of the grid below the pointer, also after zooming and moving the image', async () => {
    const { dialog } = await openWithImage()
    await dialog.hoverSource([20, 3])
    expect(dialog.hoveredRegion()).toBe('16,0 16x16')
    for (const point of [[16, 16], [24, 20], [31, 31]] as const) {
      await dialog.clickSource(point)
      expect(dialog.selectedRegions()).toEqual(['16,16 16x16'])
      await dialog.click('Clear selection')
    }
    await dialog.click('Zoom in')
    await dialog.click('Pan')
    await dialog.dragSource([0, 0], [10, 6])
    await dialog.click('Pan')
    await dialog.clickSource([31, 31])
    expect(dialog.selectedRegions()).toEqual(['16,16 16x16'])
  })

  it('snaps to the grid again after the dialog was opened again, but keeps the setting for another image', async () => {
    const { dialog } = await openWithImage()
    await dialog.click('Snap to grid')
    await dialog.chooseFile(makePng('other.png'))
    await dialog.clickSource([20, 3])
    expect(dialog.selectedRegions()).toEqual(['20,3 16x16'])
    await reopen({ dialog })
    await dialog.chooseFile(TILES)
    await dialog.clickSource([20, 3])
    expect(dialog.selectedRegions()).toEqual(['16,0 16x16'])
  })

  it('keeps the region inside the image', async () => {
    const { dialog } = await openWithImage()
    await dialog.clickSource([63, 31])
    expect(dialog.selectedRegions()).toEqual(['48,16 16x16'])
  })

  it.each([false, true])('replaces the selection, and removes it with a second click (StrictMode: %s)', async (strict) => {
    const { dialog } = await openWithImage({ strict })
    await dialog.clickSource([0, 0])
    await dialog.clickSource([16, 0])
    expect(dialog.selectedRegions()).toEqual(['16,0 16x16'])
    await dialog.clickSource([16, 0])
    expect(dialog.selectedRegions()).toEqual([])
  })

  it('selects several tiles with the matrix', async () => {
    const { dialog } = await openWithImage()
    await dialog.setMatrix(2, 2)
    await dialog.clickSource([40, 5])
    expect(dialog.selectedRegions()).toEqual(['32,0 16x16', '48,0 16x16', '32,16 16x16', '48,16 16x16'])
  })

  it.each([[0, 40, '1x32'], [-2, 3, '1x3']])('limits a matrix of %i x %i to %s', async (columns, rows, matrix) => {
    const { dialog } = await openWithImage()
    await dialog.setMatrix(columns, rows)
    expect(dialog.matrix()).toBe(matrix)
  })

  it('selects where a drag ends', async () => {
    const { dialog } = await openWithImage()
    await dialog.dragSource([0, 0], [32, 16])
    expect(dialog.selectedRegions()).toEqual(['32,16 16x16'])
  })

  it('moves the image in pan mode without selecting anything', async () => {
    const { dialog } = await openWithImage()
    expect(dialog.view()).toBe('-8,-4 25%')
    await dialog.click('Pan')
    await dialog.dragSource([0, 0], [16, 8])
    expect(dialog.view()).toBe('-4,-2 25%')
    expect(dialog.selectedRegions()).toEqual([])
    await dialog.click('Fit to view')
    expect(dialog.view()).toBe('-8,-4 25%')
  })

  it('zooms', async () => {
    const { dialog } = await openWithImage()
    await dialog.click('Zoom in')
    expect(dialog.view()).toBe('-16,-8 50%')
    expect(dialog.hasText('50%')).toBe(true)
    await dialog.clickSource([16, 16])
    expect(dialog.selectedRegions()).toEqual(['16,16 16x16'])
    await dialog.click('Zoom out')
    expect(dialog.view()).toBe('-8,-4 25%')
  })

  it('is stored once, also when it is chosen again', async () => {
    const { api, dialog } = await openWithImage()
    await dialog.chooseFile(makePng('other.png'))
    await dialog.chooseFile(TILES)
    expect(dialog.hasText('tiles.png')).toBe(true)
    expect(api.requests(STORE_IMAGE)).toEqual([{ file: 'tiles.png' }, { file: 'other.png' }, { file: 'tiles.png' }])
    expect(api.data.sourceImages.map((image) => image.fileName)).toEqual(['other.png', 'tiles.png'])
  })

  it('reports an image that could not be stored', async () => {
    const { api, dialog } = await openImport()
    api.when(STORE_IMAGE, { status: 400, body: { message: NO_PNG } })
    await dialog.chooseFile(makePng('broken.png'))
    expect(dialog.error()).toBe(NO_PNG)
    expect(dialog.hasText('Source image')).toBe(true)
  })

  it('is empty again after closing', async () => {
    const { dialog } = await openWithImage()
    await dialog.clickSource([0, 0])
    await dialog.close()
    await dialog.openImport()
    expect(dialog.hasText('Source image')).toBe(true)
    expect(dialog.selectedTileset()).not.toBe('Outdoor')
  })
})

describe('choosing a tileset', () => {
  it('starts with the active tileset and its first group', async () => {
    const { changes, dialog, store } = await setupTilesets()
    await act(async () => { store.dispatch(setActiveTilesetId(OUTDOOR_ID)) })
    await dialog.openImport()
    expect(dialog.selectedTileset()).toBe('Outdoor')
    expect(dialog.selectedGroup()).toBe('Ground')
    expect(dialog.layout()).toEqual(['0,0 | 1,0'])
    expect(changes()).toEqual([])
  })

  it('keeps the choice of the user, and starts with the active tileset again after reopening', async () => {
    const { api, dialog, store } = await setupTilesets()
    await act(async () => { store.dispatch(setActiveTilesetId(OUTDOOR_ID)) })
    await dialog.openImport('Cave')
    // Saving loads the list of tilesets again.
    await dialog.resize('W', '2')
    expect(api.requests(`PUT /api/tilesets/${CAVE_ID}/groups`)).toHaveLength(1)
    expect(dialog.selectedTileset()).toBe('Cave')
    await dialog.selectTileset('Select tileset')
    expect(dialog.hasText('Select a tileset to edit.')).toBe(true)
    await dialog.close()
    await dialog.openImport()
    expect(dialog.selectedTileset()).toBe('Outdoor')
  })

  it('shows the first group of the tileset', async () => {
    const { dialog } = await openImport()
    expect(dialog.selectedTileset()).toBe('Outdoor')
    expect(dialog.groups()).toEqual(['Ground', 'Walls', 'Objects'])
    expect(dialog.selectedGroup()).toBe('Ground')
    expect(['W', 'H', 'Type'].map((label) => dialog.value(label))).toEqual(['2', '1', 'Floor'])
    expect(dialog.layout()).toEqual(['0,0 | 1,0'])
  })

  it('shows another group', async () => {
    const { dialog } = await openImport()
    await dialog.selectGroup('Walls')
    expect(dialog.value('Type')).toBe('Wall')
    expect(dialog.layout()).toEqual(['2,0'])
  })

  it('shows another tileset', async () => {
    const { dialog } = await openImport()
    await dialog.selectTileset('Cave')
    expect(dialog.selectedGroup()).toBe('Rocks')
    expect(dialog.layout()).toEqual(['0,0'])
  })

  it('drops the selected region when the first tileset is chosen', async () => {
    const { dialog, store } = await setupTilesets()
    await act(async () => { store.dispatch(clearActiveTileset()) })
    await dialog.openImport()
    await dialog.chooseFile(TILES)
    await dialog.clickSource([16, 0])
    expect(dialog.selectedRegions()).toEqual(['16,0 16x16'])
    expect(dialog.addAction()).toBeNull()
    await dialog.selectTileset('Outdoor')
    expect(dialog.selectedRegions()).toEqual([])
    expect(dialog.addAction()).toBeNull()
  })

  it.each([['Cave', 'Outdoor'], ['Outdoor', 'Cave']])('drops the selected region when changing from %s to %s', async (from, to) => {
    const { changes, dialog } = await setupTilesets()
    await dialog.openImport(from)
    await dialog.chooseFile(TILES)
    await dialog.clickSource([16, 0])
    await dialog.selectTileset(to)
    expect(dialog.selectedRegions()).toEqual([])
    expect(dialog.addAction()).toBeNull()
    expect(changes()).toEqual([])
  })

  it('keeps all tiles when a region is assigned after changing the tileset', async () => {
    const { dialog, savedGroups } = await setupTilesets()
    await dialog.openImport('Cave')
    await dialog.chooseFile(TILES)
    await dialog.clickSource([16, 0])
    await dialog.selectTileset('Outdoor')
    await dialog.clickSource([16, 0])
    await dialog.addSelected()
    expect(dialog.layout()).toEqual(['0,0 | 1,0', 'tiles.png@16,0 | -'])
    await dialog.resize('H', '3')
    expect(savedGroups()[0]).toBe('Ground floor 2x3: 0,0>0,0 1,0>1,0 4,0>0,1')
    await reopen({ dialog })
    expect(dialog.layout()).toEqual(['0,0 | 1,0', '4,0 | -', '- | -'])
  })
})

describe('assigning regions', () => {
  it('adds the region to the group and uploads the image', async () => {
    const { api, changes, dialog } = await openWithImage()
    expect(dialog.addAction()).toBeNull()
    await dialog.click('Snap to grid')
    await dialog.clickSource([20, 3])
    await dialog.addSelected()

    // The second request saves the position in the layout.
    expect(changes()).toEqual([ASSIGN, PUT_GROUPS])
    expect(api.requests(ASSIGN)).toEqual([{
      tile: { clientId: '5', sourceX: 20, sourceY: 3, width: 16, height: 16, source: { imageId: api.data.sourceImages[0].id, x: 20, y: 3 }, blockedColors: [], deletedPixels: [], animated: false, frames: null },
    }])
    expect(dialog.layout()).toEqual(['0,0 | 1,0', 'tiles.png@20,3 | -'])
    expect(dialog.selectedRegions()).toEqual([])
    await reopen({ dialog })
    expect(dialog.layout()).toEqual(['0,0 | 1,0', '4,0 | -'])
  })

  it('uploads several regions one after the other', async () => {
    const { api, dialog, editor } = await openWithImage({ api: (mock) => mock.when(ASSIGN, { delay: 2000 }) })
    await dialog.setMatrix(2, 1)
    await dialog.clickSource([0, 16])
    await dialog.addSelected()
    expect(dialog.layout()).toEqual(['0,0 | 1,0', 'tiles.png@0,16 | tiles.png@16,16'])
    expect(api.requests(ASSIGN)).toHaveLength(1)
    await editor.wait(2000)
    expect(api.requests(ASSIGN)).toMatchObject([{ tile: { sourceX: 0, sourceY: 16 } }, { tile: { sourceX: 16, sourceY: 16 } }])
    await editor.wait(3000)
  })

  it('keeps a tile when the group changes during its upload', async () => {
    const { api, changes, dialog, editor, savedGroups } = await openWithImage()
    api.when(ASSIGN, { delay: 2000 })
    await dialog.clickSource([0, 0])
    await dialog.addSelected()
    await dialog.resize('W', '3')
    expect(changes()).toEqual([ASSIGN])
    await editor.wait(2000)
    expect(changes()).toEqual([ASSIGN, PUT_GROUPS])
    expect(savedGroups()[0]).toBe('Ground floor 3x2: 0,0>0,0 1,0>1,0 4,0>0,1')
    await reopen({ dialog })
    expect(dialog.layout()).toEqual(['0,0 | 1,0 | -', '4,0 | - | -'])
  })

  it('removes a failed tile, but keeps the other changes made during its upload', async () => {
    const { api, dialog, editor, savedGroups } = await openWithImage()
    api.when(ASSIGN, { delay: 2000, status: 500 })
    await dialog.clickSource([0, 0])
    await dialog.addSelected()
    await dialog.resize('W', '3')
    await editor.wait(2000)
    expect(dialog.error()).toBe('Failed to assign the tile.')
    expect(savedGroups()[0]).toBe('Ground floor 3x1: 0,0>0,0 1,0>1,0')
  })

  it('saves the new slot with the next change of the groups', async () => {
    const { dialog, savedGroups } = await openWithImage()
    await dialog.clickSource([0, 0])
    await dialog.addSelected()
    await dialog.resize('H', '3')
    expect(savedGroups()[0]).toBe('Ground floor 2x3: 0,0>0,0 1,0>1,0 4,0>0,1')
  })

  it('saves the slot of each region assigned at once', async () => {
    const { dialog, savedGroups } = await openWithImage()
    await dialog.setMatrix(2, 1)
    await dialog.clickSource([0, 0])
    await dialog.addSelected()
    await dialog.resize('H', '3')
    expect(savedGroups()[0]).toBe('Ground floor 2x3: 0,0>0,0 1,0>1,0 4,0>0,1 5,0>1,1')
  })

  it('assigns the same region again to another group', async () => {
    const { changes, dialog } = await openWithImage()
    await dialog.clickSource([0, 0])
    await dialog.addSelected()
    await dialog.selectGroup('Walls')
    await dialog.clickSource([0, 0])
    await dialog.addSelected()
    expect(changes()).toEqual([ASSIGN, PUT_GROUPS, `POST /api/tilesets/${OUTDOOR_ID}/groups/walls/tiles`, PUT_GROUPS])
    expect(dialog.layout()).toEqual(['2,0 | tiles.png@0,0'])
  })

  it('keeps the place of a tile that was assigned to a gap', async () => {
    const { dialog } = await openWithImage()
    await dialog.resize('W', '3')
    await dialog.dragTile([1, 0], [2, 0])
    await dialog.clickSource([0, 0])
    await dialog.addSelected()
    expect(dialog.layout()).toEqual(['0,0 | tiles.png@0,0 | 1,0'])
    await reopen({ dialog })
    expect(dialog.layout()).toEqual(['0,0 | 4,0 | 1,0'])
  })

  it('saves the position when the dialog is closed during the upload', async () => {
    const { api, dialog, editor, savedGroups } = await openWithImage()
    api.when(ASSIGN, { delay: 2000 })
    await dialog.clickSource([0, 0])
    await dialog.addSelected()
    await dialog.close()
    await editor.wait(3000)
    expect(savedGroups()[0]).toBe('Ground floor 2x2: 0,0>0,0 1,0>1,0 4,0>0,1')
  })

  it.each([
    ['without a position', [[0, 0], [2, 0]], ['0,0 | 2,0 | 1,0', '3,0 | - | -']],
    ['on the same cell', [[0, 0], [2, 0], [2, 0], [0, 0]], ['0,0 | 2,0 | 1,0', '3,0 | - | -']],
  ])('shows tiles %s in cells of their own', async (_, positions, expected) => {
    const group = makeTileGroup('water', 'Water', 'water', 3, 1, ['0,0', '1,0', '2,0', '3,0'])
    group.tileRefs = positions.map(([x, y], index) => ({ tileId: index + 1, x, y }))
    const { dialog, editor, store } = await setupTilesets({ outdoorGroups: [group] })
    await act(async () => { store.dispatch(setActiveTilesetId(OUTDOOR_ID)) })
    expect(editor.paletteSize()).toBe(4)
    await dialog.openImport('Outdoor')
    expect(dialog.layout()).toEqual(expected)
    await dialog.close()
    await dialog.openEdit('Outdoor')
    expect(dialog.layout()).toEqual(expected)
  })

  it('saves only the latest state after a slow save', async () => {
    const { api, changes, dialog, editor, savedGroups } = await openWithImage()
    api.when(PUT_GROUPS, { delay: 2000 })
    await dialog.resize('W', '3')
    await dialog.resize('W', '4')
    await dialog.resize('W', '5')
    expect(changes()).toEqual([PUT_GROUPS])
    await editor.wait(2000)
    expect(changes()).toEqual([PUT_GROUPS, PUT_GROUPS])
    expect(savedGroups()[0]).toContain('Ground floor 5x')
    await editor.wait(2000)
    expect(changes()).toHaveLength(2)
  })

  it('assigns a tile only after the running save', async () => {
    const { api, changes, dialog, editor } = await openWithImage()
    api.when(PUT_GROUPS, { delay: 2000 })
    await dialog.resize('W', '3')
    await dialog.clickSource([0, 0])
    await dialog.addSelected()
    expect(changes()).toEqual([PUT_GROUPS])
    await editor.wait(2000)
    expect(changes()).toEqual([PUT_GROUPS, ASSIGN, PUT_GROUPS])
  })

  it('saves the changes of a failed save with the next one', async () => {
    const { api, changes, dialog, savedGroups } = await openWithImage()
    api.when(PUT_GROUPS, { status: 500 })
    await dialog.resize('W', '3')
    expect(dialog.error()).not.toBeNull()
    expect(changes()).toEqual([PUT_GROUPS])
    api.when(PUT_GROUPS, {})
    await dialog.resize('H', '3')
    expect(savedGroups()[0]).toContain('Ground floor 3x3')
  })

  it.each(['closing the dialog', 'changing the tileset'])('finishes a waiting save after %s', async (action) => {
    const { api, changes, dialog, editor, savedGroups } = await openWithImage()
    api.when(ASSIGN, { delay: 2000 })
    await dialog.clickSource([0, 0])
    await dialog.addSelected()
    await dialog.resize('W', '3')
    if (action === 'closing the dialog') await dialog.close()
    else await dialog.selectTileset('Cave')
    expect(changes()).toEqual([ASSIGN])
    await editor.wait(3000)
    expect(changes()).toEqual([ASSIGN, PUT_GROUPS])
    expect(savedGroups()[0]).toBe('Ground floor 3x2: 0,0>0,0 1,0>1,0 4,0>0,1')
  })

  it('saves only the settings of the own tiles in each group', async () => {
    const { dialog, savedGroup } = await openImport({
      outdoor: {
        tileMap: {
          '0,0': { animated: true, frameCount: 2, frameDuration: 120, frameSlots: [{ col: 0, row: 0 }, { col: 1, row: 0 }] },
          '1,0': { animated: false, blockedColors: ['#ff0000'] },
          '2,0': { animated: false },
        },
      },
      outdoorGroups: [
        makeTileGroup('ground', 'Ground', 'floor', 1, 1, ['0,0']),
        makeTileGroup('walls', 'Walls', 'wall', 1, 1, ['2,0'], { tileOverrides: { 1: { animationLoop: true }, 3: { solid: false } } }),
      ],
    })
    await dialog.resize('W', '2')
    expect(Object.keys(savedGroup('ground').metadata.tileOverrides!)).toEqual(['1'])
    expect(savedGroup('walls').metadata.tileOverrides).toEqual({ 3: { solid: false } })
  })

  it('names the number of tiles and the active group', async () => {
    const { dialog } = await openWithImage()
    expect(dialog.hasText('Click the image to select tiles')).toBe(true)
    await dialog.clickSource([0, 0])
    expect([dialog.hasText('1 tile selected'), dialog.addAction()]).toEqual([true, 'Add to Ground'])
    await dialog.setMatrix(3, 2)
    await dialog.clickSource([0, 0])
    await dialog.selectGroup('Walls')
    expect([dialog.hasText('6 tiles selected'), dialog.addAction()]).toEqual([true, 'Add to Walls'])
    await dialog.click('Clear selection')
    expect([dialog.selectedRegions(), dialog.addAction()]).toEqual([[], null])
    expect(dialog.hasText('Click the image to select tiles')).toBe(false)
  })

  it('marks regions that are in a group, but only on their own image', async () => {
    const { dialog } = await openWithImage()
    // The first tiles have no known source.
    expect(dialog.usedRegions()).toEqual([])
    await dialog.clickSource([16, 0])
    expect(dialog.usedRegions()).toEqual([])
    await dialog.addSelected()
    expect(dialog.usedRegions()).toEqual(['active 16,0'])
    await dialog.selectGroup('Walls')
    await dialog.clickSource([32, 16])
    await dialog.addSelected()
    expect(dialog.usedRegions()).toEqual(['other 16,0', 'active 32,16'])

    await dialog.selectGroup('Ground')
    await dialog.selectTile([0, 1])
    expect(dialog.usedRegions()).toEqual(['other 32,16', 'selected 16,0'])
    await dialog.type('X', '20')
    await dialog.leave('X')
    expect(dialog.usedRegions()).toEqual(['other 32,16', 'selected 20,0'])

    // A used region can be selected and added again.
    await dialog.clickSource([32, 16])
    expect(dialog.selectedRegions()).toEqual(['32,16 16x16'])
    await dialog.removeTile([0, 1])
    expect(dialog.usedRegions()).toEqual(['other 32,16'])
    await dialog.chooseFile(makePng('other.png'))
    expect(dialog.usedRegions()).toEqual([])
  })

  it('highlights the new tiles for a moment', async () => {
    const { dialog, editor } = await openWithImage()
    await dialog.setMatrix(2, 1)
    await dialog.clickSource([16, 0])
    await dialog.addSelected()
    expect(dialog.addedTiles()).toHaveLength(2)
    await editor.wait(1500)
    expect(dialog.addedTiles()).toEqual([])
  })

  it.each([0, 2000])('creates a group in the arrangement of the selection if there is none, with saves of %i ms', async (delay) => {
    const { api, changes, dialog, editor } = await openWithImage({ outdoorGroups: [], api: (mock) => mock.when(PUT_GROUPS, { delay }) })
    await dialog.setMatrix(3, 2)
    await dialog.clickSource([16, 0])
    expect(dialog.addAction()).toBe('Add to new group')
    await dialog.addSelected()
    expect(dialog.groups()).toEqual(['Group 1'])
    await editor.wait(8000)
    const upload = expect.stringMatching(/^POST .*\/tiles$/)
    expect(changes()).toEqual([PUT_GROUPS, ...Array(6).fill(upload), PUT_GROUPS])
    expect(dialog.error()).toBeNull()
    expect(dialog.layout()).toEqual([
      'tiles.png@16,0 | tiles.png@32,0 | tiles.png@48,0',
      'tiles.png@16,16 | tiles.png@32,16 | tiles.png@48,16',
    ])
    const [group] = api.data.tilesets.find((tileset) => tileset.id === OUTDOOR_ID)!.groups
    expect(group).toMatchObject({ name: 'Group 1', metadata: { width: 3, height: 2 } })
    expect(group.tiles).toHaveLength(6)
  })

  it('keeps the empty new group when it could not be saved', async () => {
    const { api, dialog, editor } = await openWithImage({ outdoorGroups: [], api: (mock) => mock.when(PUT_GROUPS, { status: 500 }) })
    await dialog.clickSource([0, 0])
    await dialog.addSelected()
    await editor.wait(3000)
    expect(dialog.groups()).toEqual(['Group 1'])
    expect(dialog.layout()).toEqual(['-'])
    api.when(PUT_GROUPS, {})
    await dialog.clickSource([0, 0])
    await dialog.addSelected()
    await editor.wait(3000)
    expect(dialog.layout()).toEqual(['tiles.png@0,0'])
    expect(dialog.error()).toBeNull()
  })

  it.each([true, false])('reconciles a mixed batch when the first request succeeds: %s', async (firstSucceeds) => {
    const { api, dialog, editor } = await openWithImage()
    api.when(ASSIGN, { delay: 2000, status: firstSucceeds ? undefined : 500 })
    await dialog.setMatrix(2, 1)
    await dialog.clickSource([0, 0])
    await dialog.addSelected()
    api.when(ASSIGN, firstSucceeds ? { status: 500 } : {})
    await editor.wait(3000)
    expect(api.requests(ASSIGN)).toHaveLength(2)
    expect(dialog.error()).toBe('Failed to assign 1 of 2 tiles.')
    const layout = dialog.layout()
    expect(layout).toEqual(['0,0 | 1,0', firstSucceeds ? 'tiles.png@0,0 | -' : '- | tiles.png@16,0'])
    await reopen({ dialog })
    expect(dialog.layout()).toEqual(['0,0 | 1,0', firstSucceeds ? '4,0 | -' : '- | 4,0'])
  })

  it('keeps a successful earlier assignment when the next batch fails', async () => {
    const { api, dialog } = await openWithImage()
    await dialog.clickSource([0, 0])
    await dialog.addSelected()
    api.when(ASSIGN, { status: 500 })
    await dialog.clickSource([16, 0])
    await dialog.addSelected()
    expect(dialog.layout()).toEqual(['0,0 | 1,0', 'tiles.png@0,0 | -'])
    await reopen({ dialog })
    expect(dialog.layout()).toEqual(['0,0 | 1,0', '4,0 | -'])
  })

  it('removes an entirely failed assignment and clears the error on retry', async () => {
    const { api, dialog } = await openWithImage()
    api.when(ASSIGN, { status: 500 })
    await dialog.clickSource([0, 0])
    await dialog.addSelected()
    expect(dialog.error()).toBe('Failed to assign the tile.')
    expect(dialog.layout()).toEqual(['0,0 | 1,0'])
    api.when(ASSIGN, {})
    await dialog.clickSource([0, 0])
    await dialog.addSelected()
    expect(dialog.error()).toBeNull()
    expect(dialog.layout()).toEqual(['0,0 | 1,0', 'tiles.png@0,0 | -'])
  })

  it('discards the previous selection until a different-sized replacement is stored', async () => {
    const { api, dialog, editor } = await openWithImage()
    await dialog.clickSource([16, 0])
    api.when(STORE_IMAGE, { delay: 2000 })
    await dialog.chooseFile(makePng('larger.png'))
    expect(dialog.hasText('Uploading larger.png…')).toBe(true)
    expect(dialog.addAction()).toBeNull()
    expect(api.requests(ASSIGN)).toEqual([])
    await editor.wait(2000)
    expect(dialog.selectedRegions()).toEqual([])
    expect(dialog.addAction()).toBeNull()
    await dialog.clickSource([0, 48])
    await dialog.addSelected()
    expect(api.requests(ASSIGN)).toMatchObject([{ tile: { source: { imageId: api.data.sourceImages[0].id, x: 0, y: 48 } } }])
  })

  it('ignores an image that is stored after the dialog was closed', async () => {
    const { api, dialog, editor } = await openImport()
    api.when(STORE_IMAGE, { delay: 2000 })
    await dialog.chooseFile(TILES)
    await dialog.close()
    await dialog.openImport('Outdoor')
    await editor.wait(3000)
    expect(dialog.hasText('Source image')).toBe(true)
  })

  it('keeps assignment unavailable after a broken replacement and recovers on a valid PNG', async () => {
    const { api, dialog } = await openWithImage()
    await dialog.clickSource([16, 0])
    api.when(STORE_IMAGE, { status: 400, body: { message: NO_PNG } })
    await dialog.chooseFile(makePng('broken.png'))
    expect(dialog.error()).toBe(NO_PNG)
    expect(dialog.addAction()).toBeNull()
    api.when(STORE_IMAGE, {})
    await dialog.chooseFile(makePng('other.png'))
    expect(dialog.error()).toBeNull()
    expect(dialog.selectedRegions()).toEqual([])
    expect(api.requests(ASSIGN)).toEqual([])
  })
})

describe('groups', () => {
  it('adds a group and selects it', async () => {
    const { api, changes, dialog, savedGroup, savedGroups } = await openImport()
    await dialog.click('New group')
    expect(changes()).toEqual([PUT_GROUPS])
    expect(dialog.selectedGroup()).toBe('Group 4')
    await dialog.type('Name', 'Lake')
    await dialog.resize('W', '2')
    await dialog.resize('H', '3')
    await dialog.choose('Type', 'Water')
    expect(dialog.selectedGroup()).toBe('Lake')
    expect(dialog.layout()).toEqual(['- | -', '- | -', '- | -'])
    expect(savedGroups()[3]).toBe('Lake water 2x3:')
    const { id } = api.requests<Array<{ id: string }>>(PUT_GROUPS).at(-1)![3]
    expect(savedGroup(id)).toMatchObject({ type: 'water', solid: false, metadata: { width: 2, height: 3, tileType: 'water', solid: false } })

    await reopen({ dialog })
    expect(dialog.groups()).toEqual(['Ground', 'Walls', 'Objects', 'Lake'])
  })

  it('adds only object groups in an object tileset', async () => {
    const { api, dialog } = await openImport({}, 'Furniture')
    await dialog.click('New group')
    expect(api.requests<unknown[]>('PUT /api/tilesets/42/groups').at(-1)![1]).toMatchObject({ name: 'Group 2', type: 'object', solid: true, metadata: { tileType: 'object' } })
    expect(dialog.hasControl('Type')).toBe(false)
  })

  it('assigns a tile to a new group that was not saved yet', async () => {
    const { api, changes, dialog, editor } = await openWithImage({ api: (mock) => mock.when(PUT_GROUPS, { delay: 2000 }) })
    // The new group has to wait for this save.
    await dialog.resize('W', '3')
    await dialog.click('New group')
    await dialog.clickSource([16, 0])
    await dialog.addSelected()
    await editor.wait(8000)
    expect(changes()).toEqual([PUT_GROUPS, PUT_GROUPS, expect.stringMatching(/^POST .*\/tiles$/), PUT_GROUPS])
    expect(dialog.error()).toBeNull()
    expect(dialog.layout()).toEqual(['tiles.png@16,0'])
    expect(api.data.tilesets.find((tileset) => tileset.id === OUTDOOR_ID)!.groups[3].tiles).toEqual(['4,0'])
  })

  it('saves all groups when a group is enlarged', async () => {
    const { api, changes, dialog, savedGroups } = await openImport()
    await dialog.resize('W', '3')
    expect(changes()).toEqual([PUT_GROUPS])
    expect(savedGroups()).toEqual(['Ground floor 3x1: 0,0>0,0 1,0>1,0', 'Walls wall 1x1: 2,0>0,0', 'Objects object 1x1: 3,0>0,0'])
    expect(api.requests<unknown[]>(PUT_GROUPS)[0][2]).toEqual({
      id: 'objects',
      name: 'Objects',
      type: 'object',
      orderIndex: 2,
      solid: true,
      metadata: { width: 1, height: 1, tileType: 'object', solid: true, defaultCollision: 'solid', collisionBehavior: 'group', tileOverrides: {} },
      tileRefs: [{ tileId: 4, x: 0, y: 0 }],
      tiles: ['3,0'],
    })
    expect(dialog.layout()).toEqual(['0,0 | 1,0 | -'])
  })

  const ROW = [makeTileGroup('ground', 'Ground', 'floor', 4, 1, ['0,0', '1,0', '2,0', '3,0'])]

  it('keeps tiles outside of a smaller group as unplaced tiles, and restores them', async () => {
    const { dialog, editor, savedGroups, store } = await setupTilesets({ outdoorGroups: ROW })
    await act(async () => { store.dispatch(setActiveTilesetId(OUTDOOR_ID)) })
    await dialog.openImport()
    expect(dialog.unplaced()).toEqual([])
    await dialog.resize('W', '2')
    expect(savedGroups()).toEqual(['Ground floor 2x1: 0,0>0,0 1,0>1,0 2,0>2,0 unplaced 3,0>3,0 unplaced'])
    expect([dialog.layout(), dialog.unplaced()]).toEqual([['0,0 | 1,0'], ['2,0', '3,0']])

    await dialog.close()
    expect(editor.paletteSize()).toBe(2)
    await dialog.openImport()
    expect([dialog.layout(), dialog.unplaced()]).toEqual([['0,0 | 1,0'], ['2,0', '3,0']])
    await dialog.resize('W', '4')
    expect([dialog.layout(), dialog.unplaced()]).toEqual([['0,0 | 1,0 | 2,0 | 3,0'], []])
    expect(savedGroups()).toEqual(['Ground floor 4x1: 0,0>0,0 1,0>1,0 2,0>2,0 3,0>3,0'])
  })

  it('moves unplaced tiles back into the layout', async () => {
    const { dialog } = await openImport({ outdoorGroups: ROW })
    await dialog.resize('W', '2')
    await dialog.removeTile([0, 0])
    await dialog.dragUnplaced(1, [0, 0])
    expect([dialog.layout(), dialog.unplaced()]).toEqual([['3,0 | 1,0'], ['2,0']])
    await dialog.dragUnplaced(0, [1, 0])
    expect([dialog.layout(), dialog.unplaced()]).toEqual([['3,0 | 2,0'], ['1,0']])
  })

  it('keeps the settings of an unplaced tile and can change them', async () => {
    const { dialog, savedSettings } = await openImport({ outdoorGroups: [makeTileGroup('ground', 'Ground', 'floor', 2, 1, ['0,0', '1,0'], { tileOverrides: { 2: { solid: true } } })] })
    await dialog.resize('W', '1')
    expect(savedSettings('ground', 2)).toEqual({ solid: true })
    await dialog.selectUnplaced(0)
    await dialog.openTab('Collision')
    expect(dialog.value('Collision')).toBe('Solid')
  })

  it('applies a new size only with Enter or when leaving the field', async () => {
    const { changes, dialog, savedGroups } = await openImport()
    await dialog.type('W', '1')
    await dialog.type('W', '')
    await dialog.type('W', '12')
    expect(changes()).toEqual([])
    expect(dialog.layout()).toEqual(['0,0 | 1,0'])
    await dialog.leave('W')
    expect(savedGroups()[0]).toContain('Ground floor 12x1')

    await dialog.resize('W', '0')
    expect(dialog.value('W')).toBe('12')
    expect(changes()).toHaveLength(1)
  })

  it.each([
    ['Wall', 'wall', true, 'solid'],
    ['Water', 'water', false, 'none'],
  ])('changes the type of a group to %s', async (option, tileType, solid, defaultCollision) => {
    const { dialog, savedGroup } = await openImport()
    await dialog.choose('Type', option)
    expect(savedGroup('ground')).toMatchObject({ type: tileType, solid, metadata: { tileType, solid, defaultCollision } })
  })

  it('deletes a group and selects the first one', async () => {
    const { dialog, savedGroups } = await openImport()
    await dialog.selectGroup('Walls')
    await dialog.click('Delete group')
    expect(savedGroups()).toEqual(['Ground floor 2x1: 0,0>0,0 1,0>1,0', 'Objects object 1x1: 3,0>0,0'])
    expect(dialog.selectedGroup()).toBe('Ground')
  })

  it('deletes a group with the name "Objects" like any other', async () => {
    const { dialog, savedGroups } = await openImport()
    await dialog.selectGroup('Objects')
    await dialog.click('Delete group')
    expect(savedGroups()).toEqual(['Ground floor 2x1: 0,0>0,0 1,0>1,0', 'Walls wall 1x1: 2,0>0,0'])
  })

  it('explains groups in a tileset without groups', async () => {
    const { dialog } = await openImport({ outdoorGroups: [] })
    expect(dialog.groups()).toEqual([])
    expect(dialog.hasText('Tiles are arranged in groups. Create the first one, or select tiles in a source image.')).toBe(true)
  })

  it('reports a failed save and keeps the change on the screen', async () => {
    const { api, dialog } = await openImport({ api: (mock) => mock.when(PUT_GROUPS, { status: 500 }) })
    await dialog.resize('W', '3')
    expect(dialog.hasText('Could not save the tileset. Check your connection and try again.')).toBe(true)
    expect(dialog.layout()).toEqual(['0,0 | 1,0 | -'])

    api.when(PUT_GROUPS, {})
    await dialog.resize('W', '4')
    expect(dialog.error()).toBeNull()
    await reopen({ dialog })
    expect(dialog.value('W')).toBe('4')
  })

  it('renames a group', async () => {
    const { dialog, savedGroups } = await openImport()
    await dialog.type('Name', 'Big ')
    await dialog.type('Name', 'Big rocks')
    expect(savedGroups()[0]).toContain('Big rocks floor 2x1')
    expect(dialog.selectedGroup()).toBe('Big rocks')
    await dialog.type('Name', '')
    await dialog.leave('Name')
    await reopen({ dialog })
    expect(dialog.value('Name')).toBe('Big rocks')
  })

  it('saves the groups with "Try again"', async () => {
    const { api, dialog, savedGroups } = await openImport({ api: (mock) => mock.when(PUT_GROUPS, { status: 500 }) })
    await dialog.resize('W', '3')
    api.when(PUT_GROUPS, {})
    await dialog.clickText('Try again')
    expect(dialog.error()).toBeNull()
    expect(savedGroups()[0]).toContain('Ground floor 3x1')
  })
})

describe('tiles of a group', () => {
  const SPARSE = [
    makeTileGroup('ground', 'Ground', 'floor', 2, 1, ['0,0']),
    makeTileGroup('walls', 'Walls', 'wall', 1, 1, ['2,0']),
  ]

  it('moves a tile to an empty cell, and swaps two tiles', async () => {
    const { dialog, savedGroups } = await openImport({ outdoorGroups: [makeTileGroup('ground', 'Ground', 'floor', 3, 1, ['0,0', '1,0'])] })
    await dialog.dragTile([0, 0], [2, 0])
    expect(savedGroups()).toEqual(['Ground floor 3x1: 0,0>2,0 1,0>1,0'])
    await dialog.dragTile([2, 0], [1, 0])
    expect(savedGroups()).toEqual(['Ground floor 3x1: 0,0>1,0 1,0>2,0'])
    expect(dialog.layout()).toEqual(['- | 0,0 | 1,0'])
  })

  it('removes a tile with its button and leaves the cell empty', async () => {
    const { changes, dialog, savedGroups } = await openImport()
    await dialog.selectTile([0, 0])
    await dialog.removeTile([0, 0])
    expect(changes()).toEqual([PUT_GROUPS])
    expect(savedGroups()[0]).toBe('Ground floor 2x1: 1,0>1,0')
    expect(dialog.hasText('Select a tile of the group to edit it.')).toBe(true)
  })

  it('moves a tile to another group and leaves the cell empty', async () => {
    const { changes, dialog, editor, savedGroups } = await openImport()
    await dialog.openTileMenu([0, 0])
    expect(dialog.menu()).toEqual(['Move to...', 'Move to tileset...', 'Duplicate to...', 'Remove from group'])
    await dialog.clickMenu('Move to...')
    expect(dialog.menu()).toEqual(['Walls (1x1)', 'Objects (1x1)'])
    await dialog.clickMenu('Walls (1x1)')

    expect(changes()).toEqual([PUT_GROUPS])
    expect(savedGroups()).toEqual(['Ground floor 2x1: 1,0>1,0', 'Walls wall 1x2: 2,0>0,0 0,0>0,1', 'Objects object 1x1: 3,0>0,0'])
    expect(dialog.menu()).toEqual([])
    expect(editor.hasText('Moved to Walls')).toBe(true)
  })

  it('duplicates a tile to another group with its settings', async () => {
    const { dialog, editor, savedGroups, savedSettings } = await openImport({
      outdoorGroups: [makeTileGroup('ground', 'Ground', 'floor', 1, 1, ['0,0'], { tileOverrides: { 1: { solid: true } } }), SPARSE[1]],
    })
    await dialog.openTileMenu([0, 0])
    await dialog.clickMenu('Duplicate to...')
    await dialog.clickMenu('Walls (1x1)')
    expect(savedGroups()).toEqual(['Ground floor 1x1: 0,0>0,0', 'Walls wall 1x2: 2,0>0,0 0,0>0,1'])
    expect(savedSettings('walls', 1)).toEqual({ solid: true })
    expect(savedSettings('ground', 1)).toEqual({ solid: true })
    expect(editor.hasText('Duplicated to Walls')).toBe(true)
  })

  it.each(['Duplicate to...', 'Move to...'])('%s fills a gap and preserves positions on reload', async (action) => {
    const { dialog, savedGroups } = await openImport({ outdoorGroups: SPARSE })
    await dialog.dragTile([0, 0], [1, 0])
    await dialog.selectGroup('Walls')
    await dialog.openTileMenu([0, 0])
    await dialog.clickMenu(action)
    await dialog.clickMenu('Ground (2x1)')
    expect(savedGroups()[0]).toBe('Ground floor 2x1: 0,0>1,0 2,0>0,0')
    await dialog.selectGroup('Ground')
    expect(dialog.layout()).toEqual(['2,0 | 0,0'])
    await reopen({ dialog })
    expect(dialog.layout()).toEqual(['2,0 | 0,0'])
  })

  it('removes a tile with the menu and leaves the cell empty', async () => {
    const { dialog, editor, savedGroups } = await openImport()
    await dialog.openTileMenu([0, 0])
    await dialog.clickMenu('Remove from group')
    expect(savedGroups()[0]).toBe('Ground floor 2x1: 1,0>1,0')
    expect(editor.hasText('Removed from Ground')).toBe(true)
  })

  it('keeps the height when the menu removes a tile', async () => {
    const { dialog, savedGroups } = await openImport({ outdoorGroups: [makeTileGroup('ground', 'Ground', 'floor', 1, 2, ['0,0', '1,0'])] })
    await dialog.openTileMenu([0, 0])
    await dialog.clickMenu('Remove from group')
    expect(savedGroups()).toEqual(['Ground floor 1x2: 1,0>0,1'])
  })

  it('asks before the menu removes the last tile', async () => {
    const { changes, dialog, editor, savedGroups } = await openImport()
    await dialog.selectGroup('Walls')
    await dialog.openTileMenu([0, 0])
    await dialog.clickMenu('Remove from group')
    expect(editor.hasText('Remove last tile?')).toBe(true)
    await editor.clickButton('Cancel')
    await editor.wait(500)
    expect(changes()).toEqual([])

    await dialog.openTileMenu([0, 0])
    await dialog.clickMenu('Remove from group')
    await editor.clickButton('Remove')
    await editor.wait(500)
    expect(savedGroups()[1]).toBe('Walls wall 1x1:')
    expect(dialog.layout()).toEqual(['-'])
  })

  it('moves a tile to another tileset', async () => {
    const { api, changes, dialog, editor } = await openImport()
    await dialog.openTileMenu([0, 0])
    await dialog.clickMenu('Move to tileset...')
    expect(dialog.menu()).toEqual(['Cave / Rocks (1x1)', 'Furniture / Chairs (1x1)'])
    await dialog.clickMenu('Cave / Rocks (1x1)')

    // The second request saves the positions of the remaining tiles.
    expect(changes()).toEqual([MOVE, PUT_GROUPS])
    expect(api.requests(MOVE)).toEqual([{ targetTilesetId: CAVE_ID, targetGroupId: 'rocks', duplicate: false }])
    expect(dialog.layout()).toEqual(['- | 1,0'])
    expect(editor.hasText('Moved to Cave / Rocks')).toBe(true)
    await dialog.selectTileset('Cave')
    expect(dialog.layout()).toEqual(['0,0', '1,0'])
  })

  it.each(['button', 'Remove from group', 'Move to...', 'Move to tileset...'])('leaves the other tiles in their cells: %s', async (way) => {
    const { dialog } = await openImport({
      outdoorGroups: [makeTileGroup('ground', 'Ground', 'floor', 2, 2, ['0,0', '1,0', '2,0']), makeTileGroup('walls', 'Walls', 'wall', 1, 1, ['3,0'])],
    })
    if (way === 'button') {
      await dialog.removeTile([0, 0])
    } else {
      await dialog.openTileMenu([0, 0])
      await dialog.clickMenu(way)
      if (way !== 'Remove from group') await dialog.clickMenu(way === 'Move to...' ? 'Walls (1x1)' : 'Cave / Rocks (1x1)')
    }
    expect(dialog.layout()).toEqual(['- | 1,0', '2,0 | -'])
    await reopen({ dialog })
    expect(dialog.layout()).toEqual(['- | 1,0', '2,0 | -'])
  })

  it('brings the tile back when moving it to another tileset fails', async () => {
    const { dialog } = await openImport({ api: (mock) => mock.when(MOVE, { status: 500 }) })
    await dialog.openTileMenu([0, 0])
    await dialog.clickMenu('Move to tileset...')
    await dialog.clickMenu('Cave / Rocks (1x1)')
    expect(dialog.error()).toBe('Could not move the tile from "Outdoor" to another tileset. Check your connection and try again.')
    expect(dialog.layout()).toEqual(['0,0 | 1,0'])
  })

  it('shows the reason when the server rejects a move to another tileset', async () => {
    const { dialog } = await openImport({ api: (mock) => mock.when(MOVE, { status: 400, body: { message: 'Tile sizes differ' } }) })
    await dialog.openTileMenu([0, 0])
    await dialog.clickMenu('Move to tileset...')
    await dialog.clickMenu('Cave / Rocks (1x1)')
    expect(dialog.error()).toBe('Could not move the tile from "Outdoor" to another tileset. Tile sizes differ')
  })

  it('keeps the settings of a tile when a tile before it is moved to another tileset', async () => {
    const { api, dialog } = await openImport({
      outdoorGroups: [
        makeTileGroup('ground', 'Ground', 'floor', 2, 1, ['0,0', '1,0']),
        makeTileGroup('walls', 'Walls', 'wall', 1, 1, ['2,0'], { tileOverrides: { 3: { solid: false } } }),
      ],
    })
    await dialog.selectGroup('Walls')
    expect(dialog.hasSettings([0, 0])).toBe(true)
    await dialog.selectGroup('Ground')
    await dialog.openTileMenu([0, 0])
    await dialog.clickMenu('Move to tileset...')
    await dialog.clickMenu('Cave / Rocks (1x1)')

    await reopen({ dialog })
    await dialog.selectGroup('Walls')
    expect(dialog.layout()).toEqual(['2,0'])
    expect(dialog.hasSettings([0, 0])).toBe(true)
    expect(api.data.tilesets.find((tileset) => tileset.id === OUTDOOR_ID)!.groups[1].metadata!.tileOverrides).toEqual({ 3: { solid: false } })
  })
})

describe('context menu of a tile', () => {
  it('disables entries without a target', async () => {
    const { dialog } = await openImport({ outdoorGroups: [makeTileGroup('ground', 'Ground', 'floor', 2, 1, ['0,0', '1,0'])] })
    await dialog.openTileMenu([0, 0])
    await dialog.clickMenu('Move to...')
    await dialog.clickMenu('Duplicate to...')
    expect(dialog.menu()).toHaveLength(4)
  })

  it('does not open on an empty cell', async () => {
    const { dialog } = await openImport()
    await dialog.resize('W', '3')
    await dialog.openTileMenu([2, 0])
    expect(dialog.menu()).toEqual([])
  })

  it('opens after a long press', async () => {
    const { dialog } = await openImport()
    await dialog.longPress([0, 0], 400)
    expect(dialog.menu()).toEqual([])
    await dialog.longPress([0, 0], 500)
    expect(dialog.menu()).toHaveLength(4)
  })

  it('closes with a press outside', async () => {
    const { dialog } = await openImport()
    await dialog.openTileMenu([0, 0])
    await dialog.pressOutside()
    expect(dialog.menu()).toEqual([])
  })

  it('opens and leaves a list with the arrow keys, and closes with Escape', async () => {
    const { dialog, savedGroups } = await openImport()
    await dialog.openTileMenu([0, 0])
    await dialog.pressKey('ArrowRight')
    expect(dialog.menu()).toEqual(['Walls (1x1)', 'Objects (1x1)'])
    await dialog.pressKey('ArrowLeft')
    expect(dialog.menu()).toHaveLength(4)
    await dialog.pressKey('Escape')
    expect(dialog.menu()).toEqual([])

    await dialog.openTileMenu([0, 0])
    await dialog.pressKey('Enter')
    await dialog.pressKey('Enter')
    expect(savedGroups()[1]).toBe('Walls wall 1x2: 2,0>0,0 0,0>0,1')
  })

  it('navigates to Duplicate and activates the second target with Enter', async () => {
    const { dialog, savedGroups } = await openImport()
    await dialog.openTileMenu([0, 0])
    await dialog.pressKey('ArrowDown')
    await dialog.pressKey('ArrowDown')
    expect(dialog.activeMenuEntry()).toBe(2)
    await dialog.pressKey('Enter')
    expect(dialog.activeMenuEntry()).toBe(0)
    await dialog.pressKey('ArrowDown')
    expect(dialog.activeMenuEntry()).toBe(1)
    await dialog.pressKey('Enter')
    expect(savedGroups()[0]).toBe('Ground floor 2x1: 0,0>0,0 1,0>1,0')
    expect(savedGroups()[2]).toBe('Objects object 1x2: 3,0>0,0 0,0>0,1')
  })

  it('resets the highlight when returning from a submenu and reopening', async () => {
    const { dialog } = await openImport()
    await dialog.openTileMenu([0, 0])
    await dialog.pressKey('ArrowRight')
    await dialog.pressKey('ArrowDown')
    await dialog.pressKey('ArrowLeft')
    expect(dialog.activeMenuEntry()).toBe(0)
    await dialog.pressKey('ArrowDown')
    await dialog.pressKey('Escape')
    expect(dialog.menu()).toEqual([])
    await dialog.openTileMenu([0, 0])
    expect(dialog.activeMenuEntry()).toBe(0)
  })
})

describe('one dialog for import and edit', () => {
  it('opens the source image from "Edit Tileset…", adds a tile and continues without it', async () => {
    const { changes, dialog } = await setupTilesets()
    await dialog.openEdit('Outdoor')
    expect(dialog.hasText('Source image')).toBe(false)
    await dialog.clickText('Add tiles from image')
    await dialog.chooseFile(TILES)
    await dialog.clickSource([16, 0])
    await dialog.addSelected()
    expect(changes()).toEqual([ASSIGN, PUT_GROUPS])
    expect(dialog.layout()).toEqual(['0,0 | 1,0', 'tiles.png@16,0 | -'])

    await dialog.click('Close source image')
    expect(dialog.hasText('tiles.png')).toBe(false)
    await dialog.selectTile([0, 1])
    await dialog.type('X', '20')
    expect(dialog.layout()[1]).toBe('tiles.png@20,0 | -')

    // The image is still there, but not the selection.
    await dialog.clickText('Add tiles from image')
    expect(dialog.hasText('tiles.png')).toBe(true)
    expect(dialog.selectedRegions()).toEqual([])
  })

  it('changes name and type of the tileset in "Import Tiles…"', async () => {
    const { api, dialog } = await openImport()
    await dialog.type('Tileset name', 'Meadow')
    await dialog.leave('Tileset name')
    await dialog.choose('Tileset type', 'Object')
    expect(api.data.tilesets.find((tileset) => tileset.id === OUTDOOR_ID)).toMatchObject({ name: 'Meadow', type: 'object' })
    expect(dialog.selectedTileset()).toBe('Meadow')
    await dialog.selectTileset('Cave')
    expect([dialog.value('Tileset name'), dialog.value('Tileset type')]).toEqual(['Cave', 'Background'])
  })

  it('keeps the rows of tiles that were assigned just before the name was changed', async () => {
    const { api, dialog, editor } = await openWithImage({ api: (mock) => mock.when(ASSIGN, { delay: 2000 }) })
    await dialog.clickSource([16, 0])
    await dialog.addSelected()
    api.data.tilesets.find((tileset) => tileset.id === OUTDOOR_ID)!.rows = 7
    await dialog.type('Tileset name', 'Meadow')
    await dialog.leave('Tileset name')
    await editor.wait(3000)
    expect(api.requests(`PUT /api/tilesets/${OUTDOOR_ID}`)).toMatchObject([{ name: 'Meadow', rows: 7 }])
  })

  it('chooses the first image while a frame is picked', async () => {
    const { dialog } = await setupTilesets()
    await dialog.openEdit('Outdoor')
    await dialog.selectTile([0, 0])
    await dialog.openTab('Animation')
    await dialog.click('Add frame')
    await dialog.clickText('Add tiles from image')
    await dialog.chooseFile(TILES)
    await dialog.clickSource([32, 0])
    expect(dialog.frames()).toEqual(['0,0', 'tiles.png@32,0'])
  })
})

describe('stored source images', () => {
  const LIST = `GET /api/projects/${PROJECT_ID}/source-images`
  const withImages = (options: Options = {}): Options => ({ ...options, sourceImages: [makeSourceImage(91, 'other.png'), makeSourceImage(90, 'tiles.png')] })

  it('assigns a tile of a stored image without a file', async () => {
    const { api, changes, dialog } = await openImport(withImages())
    expect(dialog.storedImages()).toEqual(['other.png 64 x 32 px', 'tiles.png 64 x 32 px'])
    await dialog.chooseImage('tiles.png')
    await dialog.clickSource([32, 0])
    await dialog.addSelected()
    expect(changes()).toEqual([ASSIGN, PUT_GROUPS])
    expect(api.requests(STORE_IMAGE)).toEqual([])
    expect(api.requests(ASSIGN)).toMatchObject([{ tile: { source: { imageId: 90, x: 32, y: 0 } } }])
    expect(dialog.layout()[1]).toBe('tiles.png@32,0 | -')
  })

  it('selects the stored image when a known file is uploaded', async () => {
    const { dialog } = await openImport(withImages())
    await dialog.chooseFile(TILES)
    expect(dialog.hasText('tiles.png')).toBe(true)
    await dialog.clickText('Change image')
    expect(dialog.storedImages()).toEqual(['other.png 64 x 32 px', 'tiles.png 64 x 32 px'])
  })

  it('shows a new image first', async () => {
    const { dialog } = await openImport(withImages())
    await dialog.chooseFile(makePng('larger.png'))
    await dialog.clickSource([0, 0])
    await dialog.clickText('Change image')
    expect(dialog.storedImages()?.[0]).toBe('larger.png 64 x 64 px')
    await dialog.chooseImage('other.png')
    expect(dialog.selectedRegions()).toEqual([])
  })

  it('loads a failed list again', async () => {
    const { api, dialog } = await openImport(withImages({ api: (mock) => mock.when(LIST, { status: 500 }) }))
    expect(dialog.hasText('Could not load the images of this project.')).toBe(true)
    api.when(LIST, {})
    await dialog.clickText('Load again')
    expect(dialog.storedImages()).toHaveLength(2)
  })

  it('says that an image cannot be loaded', async () => {
    const { dialog } = await openImport(withImages())
    await dialog.failImage('tiles.png')
    expect(dialog.hasText('No preview')).toBe(true)
    await dialog.chooseImage('tiles.png')
    await dialog.failImage()
    expect(dialog.hasText('This image cannot be loaded. Choose another one, or upload it again.')).toBe(true)
    await dialog.clickText('Change image')
    await dialog.chooseImage('other.png')
    await dialog.clickSource([0, 0])
    expect(dialog.addAction()).toBe('Add to Ground')
  })

  it('starts with the image of the selected tile', async () => {
    const { dialog } = await openImport(withImages())
    await dialog.chooseImage('tiles.png')
    await dialog.clickSource([32, 0])
    await dialog.addSelected()
    await dialog.close()

    await dialog.openEdit('Outdoor')
    await dialog.selectTile([0, 0])
    await dialog.clickText('Add tiles from image')
    expect(dialog.storedImages()).toHaveLength(2)
    await dialog.click('Close source image')
    await dialog.selectTile([0, 1])
    await dialog.clickText('Add tiles from image')
    expect(dialog.hasText('tiles.png')).toBe(true)
    await dialog.clickSource([0, 0])
    expect(dialog.selectedRegions()).toEqual(['0,0 16x16'])
  })
})
