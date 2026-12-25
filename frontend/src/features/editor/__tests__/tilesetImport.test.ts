// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { makePng } from './harness/canvasStub'
import { makeTileGroup } from './harness/fixtures'
import { clearActiveTileset, setActiveTilesetId } from '../model/editorSlice'
import { CAVE_ID, openImport, openWithImage, OUTDOOR_ID, PUT_GROUPS, reopen, setupTilesets } from './harness/tilesetDialog'

const TILES = makePng('tiles.png')
const ASSIGN = `POST /api/tilesets/${OUTDOOR_ID}/groups/ground/tiles`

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
