// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeTileGroup } from './harness/fixtures'
import { CAVE_ID, openImport, OUTDOOR_ID, PUT_GROUPS, reopen } from './harness/tilesetDialog'

const MOVE = `POST /api/tilesets/${OUTDOOR_ID}/groups/ground/tiles/0/0/move`

describe('tiles of a group', () => {
  const SPARSE = [
    makeTileGroup('ground', 'Ground', 'floor', 2, 1, ['0,0']),
    makeTileGroup('walls', 'Walls', 'wall', 1, 1, ['2,0']),
  ]

  it('removes a tile with its button and leaves the cell empty', async () => {
    const { changes, dialog, savedGroups } = await openImport()
    await dialog.selectTile([0, 0])
    await dialog.removeTile([0, 0])
    expect(changes()).toEqual([PUT_GROUPS])
    expect(savedGroups()[0]).toBe('Ground floor 2x1: 1,0>1,0')
    expect([dialog.tabs(), dialog.hasText('Group settings')]).toEqual([[], true])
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

  it('removes a tile with the menu, and keeps its cell and the height of the group', async () => {
    const { dialog, editor, savedGroups } = await openImport({ outdoorGroups: [makeTileGroup('ground', 'Ground', 'floor', 1, 2, ['0,0', '1,0'])] })
    await dialog.openTileMenu([0, 0])
    await dialog.clickMenu('Remove from group')
    expect(savedGroups()).toEqual(['Ground floor 1x2: 1,0>0,1'])
    expect(editor.hasText('Removed from Ground')).toBe(true)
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
    expect(dialog.menu()).toEqual(['Terrain / Terrain tiles (3x1)', 'Props / Props tiles (3x1)', 'Cave / Rocks (1x1)', 'Furniture / Chairs (1x1)'])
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
