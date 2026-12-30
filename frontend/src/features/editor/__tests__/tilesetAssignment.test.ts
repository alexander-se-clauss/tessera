// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { makePng } from './harness/canvasStub'
import { makeTileGroup, PROJECT_ID } from './harness/fixtures'
import { setActiveTilesetId } from '../model/editorSlice'
import { openImport, openWithImage, OUTDOOR_ID, PUT_GROUPS, reopen, setupTilesets } from './harness/tilesetDialog'

const TILES = makePng('tiles.png')
const ASSIGN = `POST /api/tilesets/${OUTDOOR_ID}/groups/ground/tiles`
const STORE_IMAGE = `POST /api/projects/${PROJECT_ID}/source-images`
const NO_PNG = 'The uploaded file is not a valid PNG image.'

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

  it.each([
    ['a full group', undefined, ['0,0 | 1,0 | - | -', '4,0 | 5,0 | 6,0 | 7,0', '8,0 | 9,0 | 10,0 | 11,0'], '4x3'],
    ['an empty group', [makeTileGroup('ground', 'Ground', 'floor', 1, 1, [])], ['4,0 | 5,0 | 6,0 | 7,0', '8,0 | 9,0 | 10,0 | 11,0'], '4x2'],
  ])('TESS-339: a dragged 4x2 block keeps its arrangement in %s', async (_, outdoorGroups, layout, size) => {
    const { api, dialog, savedGroups } = await openWithImage({ outdoorGroups })
    await dialog.dragSource([3, 3], [60, 30])
    await dialog.addSelected()
    expect(api.requests<{ tile: { sourceX: number; sourceY: number } }>(ASSIGN).map(({ tile }) => [tile.sourceX, tile.sourceY]))
      .toEqual([[0, 0], [16, 0], [32, 0], [48, 0], [0, 16], [16, 16], [32, 16], [48, 16]])
    expect(savedGroups()[0]).toContain(`Ground floor ${size}`)
    await reopen({ dialog })
    expect(dialog.layout()).toEqual(layout)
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
    expect(dialog.hasText('Click or drag on the image to select tiles')).toBe(true)
    await dialog.clickSource([0, 0])
    expect([dialog.hasText('1 tile selected'), dialog.addAction()]).toEqual([true, 'Add to Ground'])
    await dialog.setMatrix(3, 2)
    await dialog.clickSource([0, 0])
    await dialog.selectGroup('Walls')
    expect([dialog.hasText('6 tiles selected'), dialog.addAction()]).toEqual([true, 'Add to Walls'])
    await dialog.click('Clear selection')
    expect([dialog.selectedRegions(), dialog.addAction()]).toEqual([[], null])
    expect(dialog.hasText('Click or drag on the image to select tiles')).toBe(false)
  })

  it('TESS-506: leaves the next step to the hint on the open image', async () => {
    const { dialog } = await openWithImage({ outdoorGroups: [makeTileGroup('ground', 'Ground', 'floor', 1, 1, [])] })
    const hints = ['No tiles yet.', 'No tiles yet. Select them in the source image to add them to this group.', 'Select a tile of the group to edit it.']
    expect(hints.map((hint) => dialog.hasText(hint))).toEqual([true, false, false])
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
