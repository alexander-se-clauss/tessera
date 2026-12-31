// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { findNeighborMaps } from '../model/mapNeighbors'
import { editorApi } from '../api/editorApi'
import type { EditorData } from './harness/fixtures'
import { FOREST_ID, makeGroup, makeMap, makeTileset, OVERWORLD_ID, PROJECT_ID, TERRAIN_ID, tileImageUrl, VILLAGE_ID } from './harness/fixtures'
import { stubCanvas } from './harness/canvasStub'
import { renderEditor } from './harness/renderEditor'

const UPDATE_GROUP = 'PUT /api/map-groups/5'
const DELETE_GROUP = 'DELETE /api/map-groups/5'
const ASSIGN_VILLAGE = 'PUT /api/maps/1/group'
const EMPTY_GRID = ['0,0 | 1,0', '0,1 | 1,1']
const GROUP = { name: 'Overworld', type: 'world', isOverworld: true, minCols: 2, minRows: 2 }

const CHECK_CONNECTION = 'Check your connection and try again.'
const errors = () => [...document.querySelectorAll('[role="alert"]')].map((alert) => alert.textContent)

function place(data: EditorData, mapId: number, gridCol: number | null, gridRow: number | null, mapGroupId = OVERWORLD_ID) {
  Object.assign(data.maps.find((map) => map.id === mapId)!, { mapGroupId, gridCol, gridRow })
}

/** Opens the group "Overworld", which is at least 2x2 cells large. */
async function openGroup(data?: (data: EditorData) => void) {
  const app = await renderEditor({ data })
  await app.editor.clickTree('Overworld')
  app.api.calls.length = 0
  return app
}

describe('grid', () => {
  it.each([
    ['has the minimum size without maps', [], EMPTY_GRID],
    ['keeps the minimum size around maps inside it', [[1, 0]], ['0,0 | Village', '0,1 | 1,1']],
    ['grows for maps outside the minimum size', [[3, 0]], ['0,0 | 1,0 | 2,0 | Village', '0,1 | 1,1 | 2,1 | 3,1']],
    ['grows for negative positions', [[-1, -1]], ['Village | 0,-1 | 1,-1', '-1,0 | 0,0 | 1,0', '-1,1 | 0,1 | 1,1']],
    ['covers all maps', [[-1, 0], [0, 2]], ['Village | 0,0 | 1,0', '-1,1 | 0,1 | 1,1', '-1,2 | Forest | 1,2']],
  ])('%s', async (_name, positions, grid) => {
    const { editor } = await openGroup((data) => positions.forEach(([col, row], index) => place(data, index + 1, col, row)))
    expect(editor.groupGrid()).toEqual(grid)
  })

  it('TESS-121: does not show unplaced maps of the group', async () => {
    const { editor } = await openGroup((data) => place(data, VILLAGE_ID, null, null))
    expect(editor.tree().slice(0, 2)).toEqual(['Overworld 1', 'Village'])
    expect(editor.groupGrid()).toEqual(EMPTY_GRID)
  })
})

describe('TESS-151: moving maps', () => {
  it('ignores occupied cells and keeps the map selected at its destination', async () => {
    const { editor, api, store } = await openGroup(data => {
      place(data, VILLAGE_ID, 0, 0)
      place(data, FOREST_ID, 1, 0)
    })
    await editor.clickGroupCell('Village')
    await editor.clickButton('Move map')
    await editor.clickGroupCell('Forest')
    expect(api.requests(ASSIGN_VILLAGE)).toEqual([])
    await editor.clickGroupCell('1,1')
    await editor.wait(100)
    expect(api.requests(ASSIGN_VILLAGE)).toEqual([{ mapGroupId: OVERWORLD_ID, gridCol: 1, gridRow: 1 }])
    expect(editor.groupGrid()).toEqual(['0,0 | Forest', '0,1 | Village'])
    expect(editor.hasText('Open map')).toBe(true)
    const maps = editorApi.endpoints.listMaps.select(PROJECT_ID)(store.getState()).data!
    const village = maps.find(map => map.id === VILLAGE_ID)!
    expect(findNeighborMaps(village, maps).north?.id).toBe(FOREST_ID)
  })

  it('preserves the original cell on cancel and on failure', async () => {
    const { editor, api } = await openGroup(data => place(data, VILLAGE_ID, 0, 0))
    await editor.clickGroupCell('Village')
    await editor.clickButton('Move map')
    await editor.clickButton('Cancel')
    expect(api.requests(ASSIGN_VILLAGE)).toEqual([])
    api.when(ASSIGN_VILLAGE, { status: 500 })
    await editor.clickButton('Move map')
    await editor.clickGroupCell('1,1')
    await editor.wait(100)
    expect(editor.groupGrid()[0]).toBe('Village | 1,0')
    expect(errors()).toEqual([`Could not move the map. ${CHECK_CONNECTION}`])
  })
})

describe('placing maps', () => {
  it('shows a placed map before the server answers', async () => {
    const { api, editor } = await openGroup()
    api.when(ASSIGN_VILLAGE, { delay: 500 })
    expect(editor.hasText('Click a cell to see details.')).toBe(true)
    await editor.clickGroupCell('1,0')
    await editor.clickButton('Village')
    await editor.wait(50)

    expect(api.requests(ASSIGN_VILLAGE)).toEqual([{ mapGroupId: OVERWORLD_ID, gridCol: 1, gridRow: 0 }])
    expect(editor.groupGrid()).toEqual(['0,0 | Village', '0,1 | 1,1'])
    expect(editor.hasText('5×4 tiles · 16×16px')).toBe(true)

    await editor.wait(1000)
    expect(editor.groupGrid()).toEqual(['0,0 | Village', '0,1 | 1,1'])
    expect(editor.tree()).toEqual(['Overworld 1', 'Village', 'Ungrouped 1', 'Forest'])
  })

  it('takes the map back with an error when placing it fails, and can place it again', async () => {
    const { api, store, editor } = await openGroup()
    api.when(ASSIGN_VILLAGE, { delay: 500, status: 500 })
    api.when('GET /api/projects/1/maps', { delay: 500 })
    const cachedVillage = () => {
      const maps = editorApi.endpoints.listMaps.select(PROJECT_ID)(store.getState()).data
      return maps?.find((map) => map.id === VILLAGE_ID)
    }
    await editor.clickGroupCell('1,0')
    await editor.clickButton('Village')
    await editor.wait(50)
    expect(editor.groupGrid()).toEqual(['0,0 | Village', '0,1 | 1,1'])

    // The map is taken back at once, without waiting for the list to be loaded again.
    await editor.wait(600)
    expect(cachedVillage()).toMatchObject({ mapGroupId: null, gridCol: null, gridRow: null })
    expect(editor.groupGrid()).toEqual(EMPTY_GRID)

    await editor.wait(500)
    expect(editor.groupGrid()).toEqual(EMPTY_GRID)
    expect(errors()).toEqual([`Could not place the map. ${CHECK_CONNECTION}`])

    api.when(ASSIGN_VILLAGE, {})
    await editor.clickButton('Village')
    await editor.wait(1000)
    expect(errors()).toEqual([])
    expect(editor.groupGrid()).toEqual(['0,0 | Village', '0,1 | 1,1'])
    expect(api.storedMap(VILLAGE_ID)).toMatchObject({ mapGroupId: OVERWORLD_ID, gridCol: 1, gridRow: 0 })
  })

  it('keeps the map selected with an error when removing it fails, and can remove it again', async () => {
    const { api, editor } = await openGroup((data) => place(data, VILLAGE_ID, 0, 0))
    api.when(ASSIGN_VILLAGE, { status: 500 })
    await editor.clickGroupCell('Village')
    await editor.clickButton('Remove from group')
    await editor.wait(100)
    expect(errors()).toEqual([`Could not remove the map from the group. ${CHECK_CONNECTION}`])
    expect(editor.groupGrid()[0]).toBe('Village | 1,0')

    api.when(ASSIGN_VILLAGE, {})
    await editor.clickButton('Remove from group')
    await editor.wait(100)
    expect(errors()).toEqual([])
    expect(editor.groupGrid()).toEqual(EMPTY_GRID)
  })

  it('removes the error of a cell when another cell is selected', async () => {
    const { api, editor } = await openGroup()
    api.when(ASSIGN_VILLAGE, { status: 500 })
    await editor.clickGroupCell('1,0')
    await editor.clickButton('Village')
    await editor.wait(100)
    expect(errors()).toHaveLength(1)

    await editor.clickGroupCell('0,0')
    expect(errors()).toEqual([])
  })

  it('removes a map from the group', async () => {
    const { api, editor } = await openGroup((data) => place(data, VILLAGE_ID, 0, 0))
    await editor.clickGroupCell('Village')
    await editor.clickButton('Remove from group')
    await editor.wait(100)

    expect(api.requests(ASSIGN_VILLAGE)).toEqual([{ mapGroupId: null, gridCol: null, gridRow: null }])
    expect(editor.groupGrid()).toEqual(EMPTY_GRID)
    expect(editor.hasText('Click a cell to see details.')).toBe(true)
  })

  it('opens a placed map', async () => {
    const { editor } = await openGroup((data) => place(data, FOREST_ID, 0, 0))
    await editor.clickGroupCell('Forest')
    await editor.clickButton('Open map')
    await editor.wait(100)

    expect(editor.shownTile([0, 0])).toBe(tileImageUrl(TERRAIN_ID, 1))
  })

  it('says when there is no map to place', async () => {
    const { editor } = await openGroup((data) => { place(data, VILLAGE_ID, 0, 0); place(data, FOREST_ID, 1, 0) })
    await editor.clickGroupCell('0,1')
    expect(editor.hasText('No unplaced maps available.')).toBe(true)
  })

  it('offers unplaced maps of this group first and none of another group', async () => {
    const { api, editor } = await openGroup((data) => {
      data.mapGroups.push(makeGroup(6, 'Crypt', 'dungeon'))
      data.maps.push(makeMap(3, 'Cave'), makeMap(4, 'Harbor'))
      place(data, VILLAGE_ID, null, null, 6)
      place(data, 4, null, null)
    })
    await editor.clickGroupCell('0,0')
    const offered = [...document.querySelectorAll('button')].filter((button) => !button.closest('[data-tree-row]')).map((button) => button.textContent ?? '')
    expect(offered.filter((name) => ['Village', 'Forest', 'Cave', 'Harbor'].includes(name))).toEqual(['Harbor', 'Forest', 'Cave'])

    await editor.clickButton('Harbor')
    await editor.wait(100)
    expect(api.storedMap(4)).toMatchObject({ mapGroupId: OVERWORLD_ID, gridCol: 0, gridRow: 0 })
    expect(api.storedMap(VILLAGE_ID).mapGroupId).toBe(6)
  })
})

describe('unplaced maps', () => {
  const HINT = 'Select an empty cell to place a map.'
  const REMOVE_VILLAGE = 'Remove "Village" from group'

  it('are listed unless an empty cell offers them for placing', async () => {
    const { editor } = await openGroup((data) => { place(data, VILLAGE_ID, null, null); place(data, FOREST_ID, 0, 0) })
    expect(editor.hasText(HINT)).toBe(true)
    expect(editor.hasButton(REMOVE_VILLAGE)).toBe(true)
    expect(editor.hasButton('Remove "Forest" from group')).toBe(false)

    await editor.clickGroupCell('Forest')
    expect(editor.hasButton(REMOVE_VILLAGE)).toBe(true)
    await editor.clickGroupCell('1,0')
    expect(editor.hasText(HINT)).toBe(false)
    await editor.clickButton('Village')
    await editor.wait(100)
    expect(editor.hasText(HINT)).toBe(false)
    expect(editor.groupGrid()[0]).toBe('Forest | Village')
  })

  it('are not listed when they belong to no group or another one', async () => {
    const { editor } = await openGroup((data) => {
      data.mapGroups.push(makeGroup(6, 'Crypt', 'dungeon'))
      place(data, VILLAGE_ID, null, null, 6)
    })
    expect(editor.hasText(HINT)).toBe(false)
  })

  it('shows a new map at once, also while a placed map is selected, and removes it without placing it', async () => {
    const { api, editor } = await openGroup((data) => place(data, FOREST_ID, 0, 0))
    await editor.clickGroupCell('Forest')
    await editor.addMapToGroup('Overworld')
    await editor.typeInto('Map name', 'Cave')
    await editor.clickButton('Create')
    await editor.wait(1000)
    expect(editor.hasButton('Remove "Cave" from group')).toBe(true)

    await editor.clickButton('Remove "Cave" from group')
    await editor.wait(100)
    expect(api.data.maps.at(-1)).toMatchObject({ name: 'Cave', mapGroupId: null, gridCol: null, gridRow: null })
    expect(editor.hasButton('Remove "Cave" from group')).toBe(false)
    // The selected map stays selected.
    expect(editor.hasButton('Open map')).toBe(true)
  })

  it('stay listed with an error when removing fails, and can be removed again', async () => {
    const { api, editor } = await openGroup((data) => place(data, VILLAGE_ID, null, null))
    api.when(ASSIGN_VILLAGE, { status: 500 })
    await editor.clickButton(REMOVE_VILLAGE)
    await editor.wait(100)
    expect(errors()).toEqual([`Could not remove the map from the group. ${CHECK_CONNECTION}`])

    api.when(ASSIGN_VILLAGE, {})
    await editor.clickButton(REMOVE_VILLAGE)
    await editor.wait(100)
    expect(errors()).toEqual([])
    expect(editor.hasText(HINT)).toBe(false)
    expect(api.storedMap(VILLAGE_ID).mapGroupId).toBeNull()
  })
})

describe('renaming', () => {
  it.each([
    ['Enter', (editor: Editor) => editor.pressKeyIn('Rename', 'Enter')],
    ['leaving the field', (editor: Editor) => editor.leaveField('Rename')],
    ['the check button', (editor: Editor) => editor.clickIcon('CheckIcon')],
  ])('saves the trimmed name with %s', async (_name, confirm) => {
    const { api, editor } = await openGroup()
    await editor.clickIcon('EditIcon')
    expect(editor.fieldValue('Rename')).toBe('Overworld')
    await editor.typeInto('Rename', ' Kingdom ')
    await confirm(editor)
    await editor.wait(100)

    expect(api.requests(UPDATE_GROUP)).toEqual([{ ...GROUP, name: 'Kingdom' }])
    expect(editor.tree()[0]).toBe('Kingdom 0')
  })

  it.each([
    ['Escape', 'Kingdom', (editor: Editor) => editor.pressKeyIn('Rename', 'Escape')],
    ['the close button', 'Kingdom', (editor: Editor) => editor.clickIcon('CloseIcon')],
    ['Enter and an empty name', '  ', (editor: Editor) => editor.pressKeyIn('Rename', 'Enter')],
    ['Enter and the same name', 'Overworld ', (editor: Editor) => editor.pressKeyIn('Rename', 'Enter')],
  ])('keeps the name with %s', async (_name, value, finish) => {
    const { api, editor } = await openGroup()
    await editor.clickIcon('EditIcon')
    await editor.typeInto('Rename', value)
    await finish(editor)
    await editor.wait(100)

    expect(api.calls).toEqual([])
    await editor.clickIcon('EditIcon')
    expect(editor.fieldValue('Rename')).toBe('Overworld')
  })

  it('keeps the typed name with an error when saving fails, and can save it again', async () => {
    const { api, editor } = await openGroup()
    api.when(UPDATE_GROUP, { status: 500 })
    await editor.clickIcon('EditIcon')
    await editor.typeInto('Rename', 'Kingdom')
    await editor.pressKeyIn('Rename', 'Enter')
    await editor.wait(100)
    expect(errors()).toEqual([`Could not rename the group. ${CHECK_CONNECTION}`])
    expect(editor.fieldValue('Rename')).toBe('Kingdom')
    expect(editor.tree()[0]).toBe('Overworld 0')

    api.when(UPDATE_GROUP, {})
    await editor.pressKeyIn('Rename', 'Enter')
    await editor.wait(100)
    expect(errors()).toEqual([])
    expect(editor.tree()[0]).toBe('Kingdom 0')
    expect(document.querySelector('input[maxlength="120"]')).toBeNull()
  })

  it('returns to the saved name when a failed change is cancelled', async () => {
    const { api, editor } = await openGroup()
    api.when(UPDATE_GROUP, { status: 500 })
    await editor.clickIcon('EditIcon')
    await editor.typeInto('Rename', 'Kingdom')
    await editor.pressKeyIn('Rename', 'Enter')
    await editor.wait(100)
    await editor.pressKeyIn('Rename', 'Escape')

    expect(errors()).toEqual([])
    expect(editor.hasText('Kingdom')).toBe(false)
  })

  it('sends one request when the field is left while saving', async () => {
    const { api, editor } = await openGroup()
    api.when(UPDATE_GROUP, { delay: 200 })
    await editor.clickIcon('EditIcon')
    await editor.typeInto('Rename', 'Kingdom')
    await editor.pressKeyIn('Rename', 'Enter')
    await editor.leaveField('Rename')
    await editor.wait(500)

    expect(api.requests(UPDATE_GROUP)).toHaveLength(1)
  })
})

describe('grid size', () => {
  it('is saved with "Apply"', async () => {
    const { api, editor } = await openGroup()
    expect(editor.isButtonDisabled('Apply')).toBe(true)
    await editor.typeInto('Columns', '3')
    await editor.typeInto('Rows', '1')
    await editor.clickButton('Apply')
    await editor.wait(100)

    expect(api.requests(UPDATE_GROUP)).toEqual([{ ...GROUP, minCols: 3, minRows: 1 }])
    expect(editor.groupGrid()).toEqual(['0,0 | 1,0 | 2,0'])
    expect(editor.isButtonDisabled('Apply')).toBe(true)
  })

  it('is limited to 1 to 64 whole columns when it is entered', async () => {
    const { api, editor } = await openGroup()
    for (const [index, [value, minCols]] of ([
      ['64', 64],
      ['65', 64],
      ['1', 1],
      ['-3', 1],
      ['2.9', 2],
      // Not a usable number: the current size is kept. That includes 0.
      ['0', 2],
      ['', 2],
    ] as const).entries()) {
      await editor.typeInto('Columns', value)
      await editor.pressKeyIn('Columns', 'Enter')
      await editor.wait(100)
      expect(api.requests(UPDATE_GROUP), `"${value}"`).toHaveLength(index + 1)
      expect(api.requests(UPDATE_GROUP).at(-1)).toEqual({ ...GROUP, minCols })
      expect(editor.fieldValue('Columns')).toBe(String(minCols))
    }
  })

  it('stays unsaved with an error when saving fails, and can be saved again', async () => {
    const { api, editor } = await openGroup()
    api.when(UPDATE_GROUP, { status: 500 })
    await editor.typeInto('Columns', '3')
    await editor.clickButton('Apply')
    await editor.wait(100)
    expect(errors()).toEqual([`Could not save the grid size. ${CHECK_CONNECTION}`])
    expect(editor.fieldValue('Columns')).toBe('3')
    expect(editor.isButtonDisabled('Apply')).toBe(false)
    expect(editor.groupGrid()).toEqual(EMPTY_GRID)

    api.when(UPDATE_GROUP, {})
    await editor.clickButton('Apply')
    await editor.wait(100)
    expect(errors()).toEqual([])
    expect(editor.isButtonDisabled('Apply')).toBe(true)
    expect(editor.groupGrid()[0]).toBe('0,0 | 1,0 | 2,0')
  })

  it('keeps a typed size when the group is renamed', async () => {
    const { api, editor } = await openGroup()
    await editor.typeInto('Columns', '3')
    await rename(editor, 'Kingdom')
    await editor.wait(100)
    expect(editor.fieldValue('Columns')).toBe('3')

    await editor.clickButton('Apply')
    await editor.wait(100)
    expect(api.data.mapGroups[0]).toMatchObject({ name: 'Kingdom', minCols: 3 })
  })

  it('keeps a typed name when a size is saved', async () => {
    const { api, editor } = await openGroup()
    await editor.clickIcon('EditIcon')
    await editor.typeInto('Rename', 'Kingdom')
    await editor.typeInto('Columns', '3')
    await editor.pressKeyIn('Columns', 'Enter')
    await editor.wait(100)
    expect(editor.fieldValue('Rename')).toBe('Kingdom')

    await editor.pressKeyIn('Rename', 'Enter')
    await editor.wait(100)
    expect(api.data.mapGroups[0]).toMatchObject({ name: 'Kingdom', minCols: 3 })
  })

  describe.each([
    ['the list is still loading', 'GET /api/projects/1/map-groups', 100],
    ['the first request is still running', UPDATE_GROUP, 0],
  ])('changing name and size while %s', (_name, slowRoute, pause) => {
    it.each(['size', 'name'])('keeps both when the %s is saved first', async (first) => {
      const { api, editor } = await openGroup()
      api.when(slowRoute, { delay: 500 })
      const steps = [() => resize(editor, '3'), () => rename(editor, 'Kingdom')]
      for (const step of first === 'size' ? steps : steps.toReversed()) {
        await step()
        await editor.wait(pause)
      }
      await editor.wait(3000)

      expect(api.requests(UPDATE_GROUP)).toHaveLength(2)
      expect(api.data.mapGroups[0]).toMatchObject({ name: 'Kingdom', minCols: 3 })
      expect(editor.tree()[0]).toBe('Kingdom 0')
      expect(editor.fieldValue('Columns')).toBe('3')
      expect(editor.isButtonDisabled('Apply')).toBe(true)
    })
  })

  it('does not send a failed size together with a new name', async () => {
    const { api, editor } = await openGroup()
    api.when(UPDATE_GROUP, { status: 500 })
    await resize(editor, '3')
    await editor.wait(100)
    api.when(UPDATE_GROUP, {})
    await rename(editor, 'Kingdom')
    await editor.wait(100)

    expect(api.requests(UPDATE_GROUP).at(-1)).toEqual({ ...GROUP, name: 'Kingdom' })
    expect(editor.fieldValue('Columns')).toBe('3')
    expect(editor.isButtonDisabled('Apply')).toBe(false)
  })
})

describe('deleting a group', () => {
  const OVERWORLD_WARNING = "This is the overworld group. Deleting it will clear the project's overworld reference."

  it('names the affected maps and the overworld, then opens a map', async () => {
    const { api, editor } = await openGroup((data) => { place(data, VILLAGE_ID, 0, 0); place(data, FOREST_ID, null, null) })
    await editor.clickButton('Delete group')
    expect(editor.openDialogs()).toEqual(['Delete "Overworld"?'])
    expect(editor.hasText('2 maps will be unassigned from this group.')).toBe(true)
    expect(editor.hasText(OVERWORLD_WARNING)).toBe(true)
    await editor.clickButton('Delete')
    await editor.wait(1000)

    expect(api.requests(DELETE_GROUP)).toHaveLength(1)
    expect(editor.openDialogs()).toEqual([])
    expect(editor.tree()).toHaveLength(3)
    expect(editor.tree()[0]).toBe('Ungrouped 2')
    expect(editor.hasButton('Brush')).toBe(true)
  })

  it('shows no hints for a group without maps that is not the overworld', async () => {
    const { api, editor } = await openGroup((data) => { data.mapGroups[0].isOverworld = false })
    await editor.clickButton('Delete group')
    expect(document.querySelector('[role="dialog"]')?.textContent).not.toMatch(/unassigned|overworld group/)
    await editor.clickButton('Cancel')
    await editor.wait(1000)

    expect(editor.openDialogs()).toEqual([])
    expect(api.calls).toEqual([])
  })

  it('keeps the dialog open with an error when the deletion fails, and can delete again', async () => {
    const { api, editor } = await openGroup()
    api.when(DELETE_GROUP, { status: 500 })
    await editor.clickButton('Delete group')
    await editor.clickButton('Delete')
    await editor.wait(1000)
    expect(errors()).toEqual([`Could not delete the group. ${CHECK_CONNECTION}`])
    expect(editor.openDialogs()).toEqual(['Delete "Overworld"?'])
    expect(editor.hasButton('Delete group')).toBe(true)

    api.when(DELETE_GROUP, { delay: 200 })
    await editor.clickButton('Delete')
    expect(editor.isButtonDisabled('Delete')).toBe(true)
    await editor.wait(1000)
    expect(editor.openDialogs()).toEqual([])
    expect(editor.hasButton('Delete group')).toBe(false)
    expect(editor.tree()[0]).toBe('Ungrouped 2')
  })

  it('loads the open map again, so that it no longer refers to the deleted group', async () => {
    const { api, store, editor } = await openGroup((data) => place(data, VILLAGE_ID, 0, 0))
    await editor.clickButton('Delete group')
    await editor.clickButton('Delete')
    await editor.wait(500)

    expect(api.storedMap(VILLAGE_ID).mapGroupId).toBeNull()
    expect(store.getState().editor.activeMapId).toBe(VILLAGE_ID)
    expect(api.requests('GET /api/maps/1')).toHaveLength(1)
    const cachedMaps = Object.values(store.getState().editorApi.queries).filter((query) => query?.endpointName === 'getMap')
    expect(cachedMaps.map((query) => query?.data)).toEqual([expect.objectContaining({ id: VILLAGE_ID, mapGroupId: null, gridCol: null })])
    expect(editor.shownTile([0, 0])).toBe(tileImageUrl(TERRAIN_ID, 0))
  })
})

describe('thumbnails', () => {
  /** Shows Village with these tiles in the group editor. */
  async function showThumbnail(size: [width: number, height: number], tiles: Array<[x: number, y: number, tileIndex: number]>, options: { composed: boolean }) {
    const app = await renderEditor({
      data: (data) => {
        place(data, VILLAGE_ID, 0, 0)
        const [village] = data.maps
        ;[village.width, village.height] = size
        village.layers[0].tiles = tiles.map(([x, y, tileIndex]) => ({ x, y, tilesetId: TERRAIN_ID, tileIndex }))
        data.tilesets[0] = makeTileset(TERRAIN_ID, 'Terrain', options.composed ? 0 : 8, {
          columns: 4,
          rows: 2,
          ...(options.composed ? { tileMap: Object.fromEntries(tiles.map(([, , index]) => [`${index % 4},${Math.floor(index / 4)}`, {}])) } : {}),
        })
      },
    })
    const canvas = stubCanvas()
    await app.editor.clickTree('Overworld')
    await app.editor.wait(50)
    return { ...app, canvas }
  }

  it('draws the section of a composed tileset at the position of the tile', async () => {
    const { editor, canvas } = await showThumbnail([10, 8], [[0, 0, 0], [1, 0, 5], [9, 7, 3]], { composed: true })
    const thumbnail = editor.thumbnail('Village')

    expect([thumbnail.width, thumbnail.height]).toEqual([96, 77])
    expect(canvas.drawnOn(thumbnail)).toEqual([
      { image: '/assets/10.png', source: [0, 0, 16, 16], target: [0, 0, 10, 10] },
      { image: '/assets/10.png', source: [16, 16, 16, 16], target: [10, 0, 9, 10] },
      { image: '/assets/10.png', source: [48, 0, 16, 16], target: [86, 67, 10, 10] },
    ])
  })

  it('draws the complete image of the tile for a tileset with single tile images', async () => {
    const { editor, canvas } = await showThumbnail([10, 8], [[0, 0, 5]], { composed: false })

    expect(canvas.drawnOn(editor.thumbnail('Village'))).toEqual([
      { image: tileImageUrl(TERRAIN_ID, 5), source: [0, 0, 64, 64], target: [0, 0, 10, 10] },
    ])
  })

  it('draws tiles without gaps when the scale is not a whole number', async () => {
    const { editor, canvas } = await showThumbnail([18, 16], [[1, 0, 0], [2, 0, 0]], { composed: true })
    expect(canvas.drawnOn(editor.thumbnail('Village')).map((call) => call.target)).toEqual([[5, 0, 6, 5], [11, 0, 5, 5]])
  })

  it('keeps the current version when the image of an outdated one arrives last', async () => {
    const { api, editor } = await renderEditor({
      data: (data) => {
        place(data, VILLAGE_ID, 0, 0)
        data.tilesets[0] = makeTileset(TERRAIN_ID, 'Terrain', 0, { imageUrl: '/assets/slow.png', columns: 4, tileMap: {} })
        data.tilesets.push(makeTileset(11, 'Snow', 0, { imageUrl: '/assets/fast.png', columns: 4, tileMap: {} }))
      },
    })
    const canvas = stubCanvas()
    canvas.hold('/assets/slow.png')
    await editor.clickTree('Overworld')

    api.data.maps[0].layers[0].tiles = [{ x: 0, y: 0, tilesetId: 11, tileIndex: 0 }]
    await editor.clickGroupCell('1,0')
    await editor.clickButton('Forest') // loads all maps again
    await editor.wait(100)
    const drawnImages = () => [...new Set(canvas.drawnOn(editor.thumbnail('Village')).map((call) => call.image))]
    expect(drawnImages()).toEqual(['/assets/fast.png'])

    canvas.release('/assets/slow.png')
    await editor.wait(10)
    expect(drawnImages()).toEqual(['/assets/fast.png'])
  })
})

type Editor = Awaited<ReturnType<typeof renderEditor>>['editor']

async function rename(editor: Editor, name: string) {
  await editor.clickIcon('EditIcon')
  await editor.typeInto('Rename', name)
  await editor.pressKeyIn('Rename', 'Enter')
}

async function resize(editor: Editor, columns: string) {
  await editor.typeInto('Columns', columns)
  await editor.pressKeyIn('Columns', 'Enter')
}
