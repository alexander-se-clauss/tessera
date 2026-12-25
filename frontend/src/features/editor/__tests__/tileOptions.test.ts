// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makePng } from './harness/canvasStub'
import { makeTileGroup } from './harness/fixtures'
import { OUTDOOR_ID, PUT_GROUPS, setupTilesets } from './harness/tilesetDialog'

type Upload = { sourceImage: string; tile: Record<string, unknown> }
type DialogName = 'Import tiles' | 'Edit tileset'

const SPRITE_UPLOAD = `POST /api/tilesets/${OUTDOOR_ID}/tiles`
const DOOR = { isStateful: true, stateDefs: [
  { id: 'closed', name: 'Closed', sprite: { tileIndex: 3, x: 0, y: 0 }, collision: 'solid' },
  { id: 'open', name: 'Open', sprite: { tileIndex: 3, x: 0, y: 0 }, collision: 'passable' },
] }

/** Opens "Outdoor" in one of the dialogs. In "Import tiles", a source image is chosen as well. */
async function openTileset(name: DialogName) {
  const app = await setupTilesets({ outdoorGroups: [
    makeTileGroup('ground', 'Ground', 'floor', 2, 1, ['0,0', '1,0']),
    makeTileGroup('walls', 'Walls', 'wall', 1, 1, ['2,0']),
    makeTileGroup('objects', 'Objects', 'object', 1, 1, ['3,0'], { tileOverrides: { 4: DOOR } }),
  ] })
  const open = () => (name === 'Edit tileset' ? app.dialog.openEdit('Outdoor') : app.dialog.openImport('Outdoor'))
  await open()
  if (name === 'Import tiles') await app.dialog.chooseFile(makePng('tiles.png'))
  app.api.calls.length = 0
  return {
    ...app,
    showGroup: (group: string) => app.dialog.selectGroup(group),
    async reopen() {
      await app.dialog.close()
      await open()
    },
  }
}

describe('tile options in "Edit tileset"', () => {
  it('keeps pixels and collision', async () => {
    const { dialog, reopen } = await openTileset('Edit tileset')
    await dialog.selectTile([0, 0])
    await dialog.clickPixel([3, 2])
    await dialog.openTab('Collision')
    await dialog.choose('Collision', 'Solid')
    await reopen()
    await dialog.selectTile([0, 0])
    await dialog.openTab('Pixels')
    expect(dialog.isMarked([3, 2])).toBe(true)
    await dialog.openTab('Collision')
    expect(dialog.value('Collision')).toBe('Solid')
  })

  it('keeps states', async () => {
    const { dialog, reopen, showGroup } = await openTileset('Edit tileset')
    await showGroup('Objects')
    await dialog.selectTile([0, 0])
    await dialog.openTab('States')
    await dialog.typeInState(2, 'name', 'Ajar')
    await dialog.addTransition()
    await reopen()
    await showGroup('Objects')
    await dialog.selectTile([0, 0])
    await dialog.openTab('States')
    expect(dialog.states()).toEqual(['Closed 3,0 Solid', 'Ajar 3,0 Passable'])
    expect(dialog.value('From')).toBe('Closed')
  })

  it('moves, duplicates and removes a tile with the context menu', async () => {
    const { dialog, savedGroups } = await openTileset('Edit tileset')
    await dialog.openTileMenu([0, 0])
    await dialog.clickMenu('Move to...')
    await dialog.clickMenu('Walls (1x1)')
    expect(savedGroups().slice(0, 2)).toEqual(['Ground floor 2x1: 1,0>1,0', 'Walls wall 1x2: 2,0>0,0 0,0>0,1'])
    await dialog.openTileMenu([1, 0])
    await dialog.clickMenu('Duplicate to...')
    await dialog.clickMenu('Walls (1x2)')
    expect(savedGroups()[1]).toBe('Walls wall 1x3: 2,0>0,0 0,0>0,1 1,0>0,2')
    await dialog.openTileMenu([1, 0])
    await dialog.clickMenu('Remove from group')
    await dialog.clickText('Remove')
    expect(savedGroups()[0]).toBe('Ground floor 2x1:')
  })

  it('moves a tile to another tileset', async () => {
    const { changes, dialog } = await openTileset('Edit tileset')
    await dialog.openTileMenu([0, 0])
    await dialog.clickMenu('Move to tileset...')
    await dialog.clickMenu('Cave / Rocks (1x1)')
    expect(changes()[0]).toBe(`POST /api/tilesets/${OUTDOOR_ID}/groups/ground/tiles/0/0/move`)
    expect(dialog.layout()).toEqual(['- | 1,0'])
  })
})

// Both names open the same dialog, but only "Import tiles" shows a source image here.
// Picking a frame while an image is shown is tested in "copies the source of a picked tile".
describe('picking from the layout', () => {
  it('adds a tile of the same group as a frame, which gets its own slot', async () => {
    const { api, dialog, reopen, savedGroups } = await openTileset('Edit tileset')
    await dialog.selectTile([0, 0])
    await dialog.openTab('Animation')
    await dialog.click('Add frame')
    expect(dialog.hasText('Cancel (Esc)')).toBe(true)
    expect(dialog.hasText('Click a tile of any group to add it as a frame.')).toBe(true)
    await dialog.selectTile([1, 0])
    expect(dialog.hasText('Cancel (Esc)')).toBe(false)
    const [upload] = api.requests<Upload>(`PUT /api/tilesets/${OUTDOOR_ID}/tiles/0/0`)
    expect(upload.sourceImage).toMatch(/ 0,0 16x16 \| .+ 1,0 16x16$| 0,0 16x16 \| .+ 16,0 16x16$/)
    expect(dialog.frames()).toEqual(['0,0', '4,0'])
    // The original is still in its place.
    expect(dialog.layout()).toEqual(['0,0 | 1,0'])
    expect(savedGroups()[0]).toBe('Ground floor 2x1: 0,0>0,0 1,0>1,0')

    await dialog.removeTile([1, 0])
    await reopen()
    await dialog.selectTile([0, 0])
    await dialog.openTab('Animation')
    expect(dialog.frames()).toEqual(['0,0', '4,0'])
  })

  it('adds a tile of another group with its pixel settings', async () => {
    const { api, dialog, showGroup } = await openTileset('Edit tileset')
    await showGroup('Walls')
    await dialog.selectTile([0, 0])
    await dialog.openTab('Pixels')
    await dialog.clickPixel([3, 2])
    await showGroup('Ground')
    await dialog.selectTile([0, 0])
    await dialog.openTab('Animation')
    await dialog.click('Add frame')
    await showGroup('Walls')
    await dialog.selectTile([0, 0])
    const [{ tile }] = api.requests<Upload>(`PUT /api/tilesets/${OUTDOOR_ID}/tiles/0/0`)
    expect(tile.frames).toMatchObject([{ deletedPixels: [] }, { deletedPixels: ['3,2'] }])
    // The tile that got the frame is selected again.
    expect(dialog.layout()).toEqual(['0,0 | 1,0'])
    expect(dialog.frames()).toEqual(['0,0', '4,0'])
  })

  it.each<DialogName>(['Import tiles', 'Edit tileset'])('uses a tile of another group as the sprite of a state in "%s"', async (name) => {
    const { api, changes, dialog, savedSettings, showGroup } = await openTileset(name)
    await showGroup('Objects')
    await dialog.selectTile([0, 0])
    await dialog.openTab('States')
    await dialog.pickStateSprite(2)
    await showGroup('Walls')
    await dialog.selectTile([0, 0])
    expect(changes()).toEqual([SPRITE_UPLOAD, PUT_GROUPS])
    expect(api.requests<Upload>(SPRITE_UPLOAD)[0].sourceImage).toMatch(/ 32,0 16x16$/)
    expect(dialog.states()).toEqual(['Closed 3,0 Solid', 'Open 4,0 Passable'])
    expect(savedSettings('objects', 4)).toMatchObject({ stateDefs: [{ id: 'closed' }, { id: 'open', sprite: { tileIndex: 4 } }] })
  })
})

it('copies the source of a picked tile', async () => {
  const { api, dialog } = await openTileset('Import tiles')
  await dialog.clickSource([16, 16])
  await dialog.addSelected()
  await dialog.selectTile([0, 0])
  await dialog.openTab('Animation')
  await dialog.click('Add frame')
  await dialog.selectTile([0, 1])
  const source = { imageId: api.data.sourceImages[0].id, x: 16, y: 16 }
  expect(api.requests<Upload>(`PUT /api/tilesets/${OUTDOOR_ID}/tiles/0/0`)[0].tile.frames).toMatchObject([{}, { source }])
  // Moving the copy does not move the original.
  await dialog.type('X', '20')
  expect(dialog.frames()).toEqual(['0,0', 'tiles.png@20,16'])
  expect(dialog.layout()[1]).toBe('tiles.png@16,16 | -')
})

it('sends a picked frame with the latest image after another upload', async () => {
  const { api, dialog } = await openTileset('Edit tileset')
  await dialog.selectTile([0, 0])
  await dialog.openTab('Animation')
  for (let count = 0; count < 2; count += 1) {
    await dialog.click('Add frame')
    await dialog.selectTile([1, 0])
  }
  const uploads = api.requests<Upload>(`PUT /api/tilesets/${OUTDOOR_ID}/tiles/0/0`)
  const images = uploads[1].sourceImage.split(' | ').map((part) => part.split(' ')[0])
  expect(new Set(images).size).toBe(1)
  expect(uploads[0].sourceImage).not.toContain(images[0])
})
