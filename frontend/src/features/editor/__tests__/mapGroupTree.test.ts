// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeGroup, makeMap, OVERWORLD_ID, TERRAIN_ID, tileImageUrl, VILLAGE_ID } from './harness/fixtures'
import { renderEditor } from './harness/renderEditor'

const CREATE_GROUP = 'POST /api/projects/1/map-groups'
const CREATE_MAP = 'POST /api/projects/1/maps'
const WORLD_WARNING = 'A world group already exists. Only one world group is recommended.'
const FOREST_TILE = tileImageUrl(TERRAIN_ID, 1)

describe('project tree', () => {
  it('sorts groups by type and name and shows their maps', async () => {
    const { editor } = await renderEditor({
      data: (data) => {
        data.mapGroups = [makeGroup(8, 'Beach', 'area'), makeGroup(6, 'Crypt', 'dungeon'), makeGroup(OVERWORLD_ID, 'Overworld'), makeGroup(7, 'Attic', 'dungeon')]
        data.maps[0].mapGroupId = 6
      },
    })

    expect(editor.tree()).toEqual([
      'Overworld 0', 'No maps',
      'Attic 0', 'No maps',
      'Crypt 1', 'Village',
      'Beach 0', 'No maps',
      'Ungrouped 1', 'Forest',
    ])
  })

  it('shows "Ungrouped" only for maps without a group, or when there are no maps', async () => {
    const grouped = await renderEditor({ data: (data) => { for (const map of data.maps) map.mapGroupId = OVERWORLD_ID } })
    expect(grouped.editor.tree()).toEqual(['Overworld 2', 'Forest', 'Village'])
  })

  it.each([
    [[makeGroup(OVERWORLD_ID, 'Overworld')], ['Overworld 0', 'No maps', 'Ungrouped 0']],
    [[], ['No maps yet']],
  ])('shows a project without maps (%#)', async (mapGroups, tree) => {
    const { editor } = await renderEditor({ data: (data) => { data.maps = []; data.mapGroups = mapGroups } })
    expect(editor.tree()).toEqual(tree)
  })

  it('collapses and expands groups', async () => {
    const { editor } = await renderEditor({ data: (data) => { data.maps[0].mapGroupId = OVERWORLD_ID } })
    await editor.toggleTree('Overworld')
    expect(editor.tree()).toEqual(['Overworld 1', 'Ungrouped 1', 'Forest'])
    await editor.toggleTree('Ungrouped')
    expect(editor.tree()).toEqual(['Overworld 1', 'Ungrouped 1'])

    await editor.toggleTree('Overworld')
    await editor.toggleTree('Ungrouped')
    expect(editor.tree()).toEqual(['Overworld 1', 'Village', 'Ungrouped 1', 'Forest'])
  })

  it('TESS-507: keeps folding, opening and adding a map to a group apart', async () => {
    const { editor } = await renderEditor({ data: (data) => { data.maps[0].mapGroupId = OVERWORLD_ID } })
    const tree = ['Overworld 1', 'Village', 'Ungrouped 1', 'Forest']
    await editor.addMapToGroup('Overworld')
    await editor.clickButton('Cancel')
    await editor.wait(1000)
    expect([editor.tree(), editor.hasButton('Delete group')]).toEqual([tree, false])
    await editor.toggleTree('Overworld')
    expect([editor.tree().length, editor.hasButton('Delete group')]).toEqual([3, false])
    await editor.toggleTree('Overworld')
    await editor.clickTree('Overworld')
    expect([editor.tree(), editor.hasButton('Delete group')]).toEqual([tree, true])
  })

  it('sorts maps by name with numbers in natural order', async () => {
    const { editor } = await renderEditor({
      data: (data) => {
        data.maps.push(makeMap(3, 'map_10', { mapGroupId: OVERWORLD_ID }), makeMap(4, 'map_2', { mapGroupId: OVERWORLD_ID }))
      },
    })
    expect(editor.tree()).toEqual(['Overworld 2', 'map_2', 'map_10', 'Ungrouped 2', 'Forest', 'Village'])
  })

  it('keeps the order when a map is saved, and still opens the most recently changed map', async () => {
    const { api, store, editor } = await renderEditor({ data: (data) => { data.maps[0].updatedAt = '2026-01-02T00:00:00.000Z' } })
    expect(editor.tree().slice(-2)).toEqual(['Forest', 'Village'])
    expect(store.getState().editor.activeMapId).toBe(VILLAGE_ID)
    await editor.selectTile(1)
    await editor.click([2, 0])
    await editor.wait(1000)
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)
    expect(editor.tree().slice(-2)).toEqual(['Forest', 'Village'])
  })

  it('TESS-246: styles the rows like the design system', async () => {
    const { editor } = await renderEditor()
    const styleOf = (name: string) => {
      const css = [...document.querySelectorAll('style')].map((style) => style.textContent).join('')
      return css.split(`.${editor.treeRow(name).className.split(' ').at(-1)}{`)[1].split('}')[0]
    }
    const active = ['background:linear-gradient(90deg, rgba(93,158,255,0.20), rgba(93,158,255,0.08));', 'border:1px solid rgba(93,158,255,0.28);']
    const inactive = ['background:rgba(255,255,255,0.025);', 'border:1px solid rgba(255,255,255,0.035);']
    const expectStyle = (name: string, parts: string[]) => { for (const part of parts) expect(styleOf(name)).toContain(part) }
    expectStyle('Village', active)
    expectStyle('Forest', inactive)
    expectStyle('Overworld', ['background:rgba(255,255,255,0.055);'])
    expectStyle('Ungrouped', ['background:transparent;'])

    await editor.clickTree('Overworld')
    expectStyle('Overworld', active)
    expectStyle('Village', inactive)
  })

  it('insets only the maps of a group along a line', async () => {
    const { editor } = await renderEditor({ data: (data) => { data.maps[0].mapGroupId = OVERWORLD_ID } })
    const lineOf = (name: string) => getComputedStyle(editor.treeRow(name).parentElement!).borderLeftWidth
    expect([lineOf('Village'), lineOf('Overworld'), lineOf('Forest')]).toEqual(['1px', '', ''])
    await editor.clickTree('Village')
    expect(lineOf('Village')).toBe('1px')
  })
})

describe('TESS-245: a group list that could not be loaded', () => {
  const MESSAGE = 'Could not load the groups'

  it('is reported and can be loaded again', async () => {
    const { api, editor } = await renderEditor({
      data: (data) => { data.maps[0].mapGroupId = OVERWORLD_ID },
      api: (api) => api.when('GET /api/projects/1/map-groups', { status: 500 }),
    })
    expect(editor.hasText(MESSAGE)).toBe(true)
    expect(editor.hasText('Forest')).toBe(true)
    expect(editor.isButtonDisabled('Add group')).toBe(true)

    api.when('GET /api/projects/1/map-groups', {})
    await editor.clickButton('Try again')
    await editor.wait(100)
    expect(editor.hasText(MESSAGE)).toBe(false)
    expect(editor.tree()).toEqual(['Overworld 1', 'Village', 'Ungrouped 1', 'Forest'])
    expect(editor.isButtonDisabled('Add group')).toBe(false)
  })

  it('is reported again when the retry fails, also without any maps', async () => {
    const { editor } = await renderEditor({
      data: (data) => { data.maps = [] },
      api: (api) => api.when('GET /api/projects/1/map-groups', { status: 500 }),
    })
    expect(editor.hasText('No maps yet')).toBe(false)
    await editor.clickButton('Try again')
    await editor.wait(100)
    expect(editor.hasText(MESSAGE)).toBe(true)
  })
})

describe('selecting in the tree', () => {
  it('opens a group and returns to a map', async () => {
    const { editor } = await renderEditor()
    await editor.clickTree('Overworld')
    expect(editor.hasButton('Delete group')).toBe(true)
    expect(editor.hasButton('Brush')).toBe(false)

    await editor.clickTree('Forest')
    await editor.wait(100)
    expect(editor.hasButton('Delete group')).toBe(false)
    expect(editor.shownTile([0, 0])).toBe(FOREST_TILE)
  })

  it('closes the open group when it is selected again and opens the first map', async () => {
    const { editor } = await renderEditor()
    await editor.clickTree('Forest')
    await editor.wait(1000)
    await editor.clickTree('Overworld')
    await editor.clickTree('Overworld')
    await editor.wait(100)

    expect(editor.hasButton('Delete group')).toBe(false)
    expect(editor.shownTile([0, 0])).toBe(tileImageUrl(TERRAIN_ID, 0))
  })

  it.each([0, 1, 2])('opens an area with %i maps as a group', async (count) => {
    const { editor } = await renderEditor({
      data: (data) => {
        data.mapGroups = [makeGroup(8, 'Beach', 'area')]
        for (const map of data.maps.slice(0, count)) map.mapGroupId = 8
      },
    })
    await editor.clickTree('Beach')
    await editor.wait(100)

    expect(editor.hasButton('Delete group')).toBe(true)
    expect(editor.hasButton('Brush')).toBe(false)
  })

  it('can rename and delete an area with one map after its map was open', async () => {
    const { api, editor } = await renderEditor({
      data: (data) => { data.mapGroups = [makeGroup(8, 'Beach', 'area')]; data.maps[1].mapGroupId = 8 },
    })
    await editor.clickTree('Forest')
    await editor.wait(100)
    await editor.clickTree('Beach')
    await editor.clickIcon('EditIcon')
    await editor.typeInto('Rename', 'Coast')
    await editor.pressKeyIn('Rename', 'Enter')
    await editor.wait(100)
    expect(editor.tree()[0]).toBe('Coast 1')

    await editor.clickButton('Delete group')
    await editor.clickButton('Delete')
    await editor.wait(1000)
    expect(api.data.mapGroups).toEqual([])
    expect(api.storedMap(2).mapGroupId).toBeNull()
  })
})

describe('creating a group', () => {
  it('marks the first world group as overworld and opens it', async () => {
    const { api, editor } = await renderEditor({ data: (data) => { data.mapGroups = [] } })
    await editor.clickButton('Add group')
    expect(editor.isButtonDisabled('Create')).toBe(true)
    await editor.typeInto('Group name', '  Kingdom ')
    expect(editor.hasText(WORLD_WARNING)).toBe(false)
    await editor.clickButton('Create')
    await editor.wait(1000)

    expect(api.requests(CREATE_GROUP)).toEqual([{ name: 'Kingdom', type: 'world', isOverworld: true }])
    expect(editor.openDialogs()).toEqual([])
    expect(editor.tree().slice(0, 2)).toEqual(['Kingdom 0', 'No maps'])
    expect(editor.hasButton('Delete group')).toBe(true)
  })

  it('warns about a second world group and does not mark it as overworld', async () => {
    const { api, editor } = await renderEditor()
    await editor.clickButton('Add group')
    await editor.typeInto('Group name', 'Sky')
    expect(editor.hasText(WORLD_WARNING)).toBe(true)
    await editor.clickButton('Create')

    expect(api.requests(CREATE_GROUP)).toEqual([{ name: 'Sky', type: 'world', isOverworld: false }])
  })

  it('marks a second world group as overworld when there is none yet', async () => {
    const { api, editor } = await renderEditor({ data: (data) => { data.mapGroups[0].isOverworld = false } })
    await editor.clickButton('Add group')
    await editor.typeInto('Group name', 'Sky')
    expect(editor.hasText(WORLD_WARNING)).toBe(true)
    await editor.clickButton('Create')

    expect(api.requests(CREATE_GROUP)).toEqual([{ name: 'Sky', type: 'world', isOverworld: true }])
  })

  it('creates a dungeon without a warning', async () => {
    const { api, editor } = await renderEditor({ data: (data) => { data.mapGroups[0].isOverworld = false } })
    await editor.clickButton('Add group')
    await editor.typeInto('Group name', 'Crypt')
    await editor.chooseInDialog('Dungeon')
    expect(editor.hasText(WORLD_WARNING)).toBe(false)
    await editor.clickButton('Create')

    expect(api.requests(CREATE_GROUP)).toEqual([{ name: 'Crypt', type: 'dungeon', isOverworld: false }])
  })

  it.each([
    ['World', { name: 'Sky', type: 'world', isOverworld: true }],
    ['Dungeon', { name: 'Sky', type: 'dungeon', isOverworld: false }],
  ])('creates one group of the type "%s" when "Create" is clicked twice', async (type, request) => {
    const { api, store, editor } = await renderEditor({ data: (data) => { data.mapGroups = [] } })
    api.when(CREATE_GROUP, { delay: 200 })
    await editor.clickButton('Add group')
    await editor.typeInto('Group name', 'Sky')
    if (type !== 'World') await editor.chooseInDialog(type)
    await editor.clickButton('Create')
    expect(editor.isButtonDisabled('Create')).toBe(true)
    const create = [...document.querySelectorAll('button')].find((button) => button.textContent === 'Create')!
    create.click()
    await editor.wait(1000)

    expect(api.requests(CREATE_GROUP)).toEqual([request])
    expect(editor.openDialogs()).toEqual([])
    expect(editor.tree().filter((entry) => entry === 'Sky 0')).toHaveLength(1)
    expect(store.getState().auth.token).not.toBeNull()
  })

  it('keeps the input with an error when creating fails, and can create it again', async () => {
    const { api, editor } = await renderEditor()
    api.when(CREATE_GROUP, { status: 500 })
    await editor.clickButton('Add group')
    await editor.typeInto('Group name', 'Crypt')
    await editor.chooseInDialog('Dungeon')
    await editor.clickButton('Create')
    await editor.wait(1000)
    expect(editor.hasText('Could not create the group. Check your connection and try again.')).toBe(true)
    expect(editor.fieldValue('Group name')).toBe('Crypt')

    api.when(CREATE_GROUP, {})
    await editor.clickButton('Create')
    await editor.wait(1000)
    expect(editor.openDialogs()).toEqual([])
    expect(editor.tree()).toContain('Crypt 0')
  })

  it('limits the name to the length the server accepts', async () => {
    const { editor } = await renderEditor()
    await editor.clickButton('Add group')
    expect(document.querySelector('[role="dialog"] input')?.getAttribute('maxlength')).toBe('120')
  })

  it.each([
    ['is loading', { delay: 5000 }],
    ['could not be loaded', { status: 500 }],
  ])('is not offered while the group list %s', async (_name, rule) => {
    const { editor } = await renderEditor({ api: (api) => api.when('GET /api/projects/1/map-groups', rule) })
    expect(editor.isButtonDisabled('Add group')).toBe(true)
    await editor.wait(5000)
    expect(editor.isButtonDisabled('Add group')).toBe('status' in rule)
  })
})

describe('creating a map', () => {
  it('submits only once when Create is clicked twice during a delayed request', async () => {
    const { api, editor } = await renderEditor()
    api.when(CREATE_MAP, { delay: 300 })
    await editor.clickButton('Add map')
    await editor.clickButton('Create')
    expect(editor.isButtonDisabled('Create')).toBe(true)
    const create = [...document.querySelectorAll('button')].find((button) => button.textContent === 'Create')!
    create.click()
    await editor.wait(1000)
    expect(api.requests(CREATE_MAP)).toHaveLength(1)
    expect(editor.openDialogs()).toEqual([])
  })

  it('keeps the name and allows retry after creation fails', async () => {
    const { api, editor } = await renderEditor()
    api.when(CREATE_MAP, { status: 500 })
    await editor.clickButton('Add map')
    await editor.typeInto('Map name', 'Harbor')
    await editor.clickButton('Create')
    await editor.wait(1000)
    expect(editor.hasText('Could not create the map. Check your connection and try again.')).toBe(true)
    expect(editor.fieldValue('Map name')).toBe('Harbor')
    expect(editor.isButtonDisabled('Create')).toBe(false)

    api.when(CREATE_MAP, {})
    await editor.clickButton('Create')
    await editor.wait(1000)
    expect(editor.openDialogs()).toEqual([])
    expect(editor.tree()).toContain('Harbor')
  })

  it('creates a map in a group and opens the group', async () => {
    const { api, editor } = await renderEditor()
    await editor.addMapToGroup('Overworld')
    expect(editor.fieldValue('Map name')).toBe('map_3')
    expect(editor.hasText('Group: Overworld')).toBe(true)
    await editor.clickButton('Create')
    await editor.wait(1000)

    expect(api.requests(CREATE_MAP)).toEqual([{ name: 'map_3', width: 10, height: 8, mapGroupId: OVERWORLD_ID }])
    expect(editor.openDialogs()).toEqual([])
    expect(editor.tree()).toEqual(['Overworld 1', 'map_3', 'Ungrouped 2', 'Forest', 'Village'])
    expect(editor.hasButton('Delete group')).toBe(true)
  })

  it('creates a map without a group, also after "Add map to group" was cancelled', async () => {
    const { api, editor } = await renderEditor()
    await editor.addMapToGroup('Overworld')
    await editor.clickButton('Cancel')
    await editor.wait(1000)
    await editor.clickButton('Add map')
    await editor.typeInto('Map name', ' Harbor ')
    await editor.clickButton('Create')
    await editor.wait(1000)

    expect(api.requests(CREATE_MAP)).toEqual([{ name: 'Harbor', width: 10, height: 8 }])
    expect(editor.tree()).toEqual(expect.arrayContaining(['Overworld 0', 'Ungrouped 3', 'Harbor']))
  })
})
