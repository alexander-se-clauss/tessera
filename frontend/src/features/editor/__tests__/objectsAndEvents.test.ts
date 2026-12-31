// @vitest-environment happy-dom
import { act } from 'react'
import { readPlacementHelp } from './harness/placementHelp'
import { describe, expect, it } from 'vitest'
import { type EditorData, FOREST_ID, makeMap, OVERWORLD_ID, makeComposedTileset, makeEvent, makeTileGroup, PROPS_ID, VILLAGE_ID } from './harness/fixtures'
import { editorApi } from '../api/editorApi'
import { AUTOSAVE_DELAY, renderEditor, tilesOf } from './harness/renderEditor'
import type { GameMap, MapEvent, MapObject } from '../model/types'

const CRATE_TILE = 0
const TILE_WITHOUT_OBJECT_TYPE = 2
const VILLAGE_OBJECTS = ['0,3:101', '3,1:100']

type Editor = Awaited<ReturnType<typeof renderEditor>>['editor']

const describeObjects = (objects: MapObject[]) => objects.map((object) => `${object.x},${object.y}:${object.objectTypeId}`).sort()

/** Requests from opening the tab are not in `api.calls`: the Events tab loads the events of all maps. */
async function openTab(tab: 'Objects' | 'Events', options?: Parameters<typeof renderEditor>[0]) {
  const app = await renderEditor(options)
  await app.editor.selectTab(tab)
  await app.editor.wait(100)
  app.api.calls.length = 0
  return app
}

async function savedMap({ api, editor }: Awaited<ReturnType<typeof renderEditor>>): Promise<GameMap> {
  await editor.wait(AUTOSAVE_DELAY + 100)
  return api.storedMap(VILLAGE_ID)
}

/** Makes a tile of "Props" an object with states, like the tab "States" of the tileset. */
function defineStates(data: EditorData, tileIndex: number, states: Record<string, unknown>) {
  const slots = ['0,0', '1,0', '2,0']
  data.tilesets = data.tilesets.map((tileset) => (tileset.id !== PROPS_ID ? tileset : makeComposedTileset(PROPS_ID, 'Props', slots, [
    makeTileGroup('props', 'Props', 'object', 3, 1, slots, { tileOverrides: { [tileIndex + 1]: { isStateful: true, ...states } } }),
  ], { type: 'object' })))
}

describe('Objects tab', () => {
  it('TESS-273: shows the states of the tile for a new object', async () => {
    const app = await openTab('Objects', {
      data: (data) => defineStates(data, TILE_WITHOUT_OBJECT_TYPE, {
        stateDefs: [
          { id: 'off', name: 'Off', sprite: { tileIndex: 2 }, collision: 'passable' },
          { id: 'on', name: 'On', sprite: { tileIndex: 1 }, collision: 'passable' },
        ],
        stateTransitions: [{ id: 't', fromStateId: 'off', toStateId: 'on' }],
      }),
    })
    await app.editor.selectTile(TILE_WITHOUT_OBJECT_TYPE)
    await app.editor.click([1, 2])
    await app.editor.wait(100)
    expect(app.editor.hasText('1 transition')).toBe(true)
    expect(app.editor.hasText('Default from tile')).toBe(false)
    const [{ config }] = app.api.requests<{ config: object }>('POST /api/projects/1/object-types')
    expect(Object.keys(config)).toEqual(['visual', 'defaultSolid'])
  })

  it('TESS-442: keeps different saved rules until a single one replaces them, which is there after a reload', async () => {
    const transitionRules: MapObject['properties']['transitionRules'] = {
      opens: { condition: 'on_interact', requirement: { item: 'small_key', consume: true } }, closes: { condition: 'on_touched' },
    }
    const app = await openTab('Objects', {
      data: (data) => {
        defineStates(data, CRATE_TILE, {
          stateDefs: ['Closed', 'Open'].map((name) => ({ id: name, name, sprite: { tileIndex: 0 }, collision: 'solid' })),
          stateTransitions: [{ id: 'opens', fromStateId: 'Closed', toStateId: 'Open' }, { id: 'closes', fromStateId: 'Open', toStateId: 'Closed' }],
        })
        data.maps.find(({ id }) => id === VILLAGE_ID)!.objects.find(({ id }) => id === 'crate-1')!.properties.transitionRules = transitionRules
      },
    })
    const { api, editor, store } = app
    const NOTE = 'These transitions were saved with different rules. A single rule replaces them and starts with: On interact, needs Small key (used up).'
    await editor.selectTool('Select')
    await editor.click([3, 1])
    expect(editor.hasText(NOTE)).toBe(true)
    await editor.wait(AUTOSAVE_DELAY + 100)
    expect(api.calls).toEqual([])

    await editor.clickButton('Use a single rule')
    const crate = (await savedMap(app)).objects.find(({ id }) => id === 'crate-1')!
    expect(crate.properties.transitionRule).toEqual(transitionRules.opens)
    expect(crate.properties).not.toHaveProperty('transitionRules')

    await editor.click([2, 0])
    await act(async () => { store.dispatch(editorApi.util.resetApiState()) })
    await editor.wait(1000)
    await editor.click([3, 1])
    expect([editor.hasText(NOTE), editor.hasButton('Use a single rule'), editor.hasText('2 transitions'), editor.hasText('Use up')]).toEqual([false, false, true, true])
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)
  })

  it('places an object of the chosen type and selects it', async () => {
    const app = await openTab('Objects')
    await app.editor.selectTile(CRATE_TILE)
    await app.editor.click([1, 2])

    expect(app.editor.property('Name')).toBe('Crate')
    const { objects } = await savedMap(app)
    expect(objects).toHaveLength(3)
    expect(objects[2]).toEqual({
      id: expect.any(String),
      objectTypeId: '100',
      x: 1,
      y: 2,
      properties: { objectTypeId: '100', currentState: null, movement: null, interaction: null, solidOverride: null },
    })
    expect(app.api.requests('POST /api/projects/1/object-types')).toHaveLength(0)
  })

  it('places an object in every cell the pointer enters while the button is down', async () => {
    const app = await openTab('Objects')
    await app.editor.selectTile(CRATE_TILE)
    await app.editor.drag([0, 0], [1, 0], [2, 0])

    expect(describeObjects((await savedMap(app)).objects)).toEqual(['0,0:100', '0,3:101', '1,0:100', '2,0:100', '3,1:100'])
  })

  it('replaces an object that starts in the same cell', async () => {
    const app = await openTab('Objects')
    await app.editor.selectTile(CRATE_TILE)
    await app.editor.click([3, 1])

    const { objects } = await savedMap(app)
    expect(describeObjects(objects)).toEqual(VILLAGE_OBJECTS)
    expect(objects.some((object) => object.id === 'crate-1')).toBe(false)
  })

  it('TESS-48: keeps the placed object when the click ends', async () => {
    const app = await openTab('Objects')
    await app.editor.selectTile(CRATE_TILE)
    await app.editor.press([1, 2])
    const placed = app.store.getState().editor.selectedObjectId
    await app.editor.release()

    expect(placed).toEqual(expect.any(String))
    expect((await savedMap(app)).objects.at(-1)?.id).toBe(placed)
  })

  it.each([
    ['a drag', (editor: Editor) => editor.drag([1, 2], [2, 2])],
    ['two quick clicks', async (editor: Editor) => {
      await editor.click([1, 2])
      await editor.click([2, 2])
    }],
  ])('TESS-61: creates one object type for %s before the response arrives', async (_name, place) => {
    const app = await openTab('Objects', { api: (api) => api.when('POST /api/projects/1/object-types', { delay: 100 }) })
    await app.editor.selectTile(TILE_WITHOUT_OBJECT_TYPE)
    await place(app.editor)
    await app.editor.wait(100)
    const { objects } = await savedMap(app)

    expect(app.api.requests('POST /api/projects/1/object-types')).toEqual([{
      name: 'Object 2',
      category: 'decoration',
      tilesetId: PROPS_ID,
      spanX: 1,
      spanY: 1,
      config: { visual: { tileIndex: 2, spanX: 1, spanY: 1 }, defaultSolid: false },
    }])
    const placed = objects.filter((object) => object.y === 2)
    expect(placed.map((object) => object.x).sort()).toEqual([1, 2])
    expect(new Set(placed.map((object) => object.objectTypeId)).size).toBe(1)
  })

  it('TESS-61: creates the object type with the next click after a failed request', async () => {
    const app = await openTab('Objects', { api: (api) => api.when('POST /api/projects/1/object-types', { status: 500 }) })
    await app.editor.selectTile(TILE_WITHOUT_OBJECT_TYPE)
    await app.editor.click([1, 2])
    await app.editor.wait(100)
    expect(app.api.requests('POST /api/projects/1/object-types')).toHaveLength(1)

    app.api.when('POST /api/projects/1/object-types', {})
    await app.editor.click([2, 2])
    await app.editor.wait(100)

    const { objects } = await savedMap(app)
    expect(app.api.requests('POST /api/projects/1/object-types')).toHaveLength(2)
    expect(objects.filter((object) => object.y === 2).map((object) => object.x)).toEqual([2])
  })

  it('TESS-52: does not place the object on another map when the map is switched before its type is created', async () => {
    const app = await openTab('Objects', { api: (api) => api.when('POST /api/projects/1/object-types', { delay: 500 }) })
    await app.editor.selectTile(TILE_WITHOUT_OBJECT_TYPE)
    await app.editor.click([1, 2])
    await app.editor.clickText('Forest')
    await app.editor.wait(5000)

    expect(describeObjects(app.api.storedMap(VILLAGE_ID).objects)).toEqual(VILLAGE_OBJECTS)
    expect(app.api.storedMap(FOREST_ID).objects).toEqual([])
  })

  it.each(['Brush', 'Select'] as const)('selects an existing object with the %s tool', async (tool) => {
    const app = await openTab('Objects')
    await app.editor.selectTool(tool)
    await app.editor.click([1, 3]) // second cell of the table
    expect(app.editor.property('Name')).toBe('Table')
    // The map marks it.
    expect(app.editor.property('Position')).toBeNull()

    await app.editor.click([2, 0])
    expect(app.editor.property('Name')).toBeNull()
    await app.editor.wait(AUTOSAVE_DELAY)
    expect(app.api.calls).toEqual([])
  })

  it('turns a tile of the object layer into an object when it is selected', async () => {
    const app = await openTab('Objects', {
      data: (data) => {
        data.maps[0].layers.find((layer) => layer.type === 'object')!.tiles = [{ x: 2, y: 0, tilesetId: PROPS_ID, tileIndex: CRATE_TILE }]
      },
    })
    await app.editor.selectTool('Select')
    await app.editor.press([2, 0])

    const map = await savedMap(app)
    expect(tilesOf(map, 'object')).toEqual([])
    expect(describeObjects(map.objects)).toEqual(['0,3:101', '2,0:100', '3,1:100'])
    expect(app.editor.property('Name')).toBe('Crate')
  })

  it('TESS-62: does not convert a tile on another map when the map is switched before its type is created', async () => {
    const tile = { x: 2, y: 0, tilesetId: PROPS_ID, tileIndex: TILE_WITHOUT_OBJECT_TYPE }
    const app = await openTab('Objects', {
      data: (data) => {
        for (const map of data.maps) map.layers.find((layer) => layer.type === 'object')!.tiles = [{ ...tile }]
      },
      api: (api) => api.when('POST /api/projects/1/object-types', { delay: 500 }),
    })
    await app.editor.selectTool('Select')
    await app.editor.press([2, 0])
    await app.editor.clickText('Forest')
    await app.editor.wait(5000)

    expect(app.api.requests('POST /api/projects/1/object-types')).toHaveLength(1)
    expect(app.api.saves(FOREST_ID)).toHaveLength(0)
    expect(tilesOf(app.api.storedMap(FOREST_ID), 'object')).toEqual([`2,0:${PROPS_ID}/${TILE_WITHOUT_OBJECT_TYPE}`])
    expect(app.api.storedMap(FOREST_ID).objects).toEqual([])
    expect(describeObjects(app.api.storedMap(VILLAGE_ID).objects)).toEqual(VILLAGE_OBJECTS)
  })

  it('TESS-274: an object that starts absent is half transparent, and can be selected and erased', async () => {
    const app = await openTab('Objects', {
      data: (data) => defineStates(data, CRATE_TILE, {
        stateDefs: [{ id: 'gone', name: 'Gone', sprite: { tileIndex: -1 }, collision: 'solid', absent: true }],
      }),
    })
    const image = (label: string) => document.querySelector<HTMLElement>(`[data-cx] [aria-label="${label}"]`)!
    expect([getComputedStyle(image('Crate')).opacity, getComputedStyle(image('Table')).opacity]).toEqual(['0.4', '1'])
    await app.editor.selectTool('Select')
    await app.editor.click([3, 1])
    expect(app.editor.property('Name')).toBe('Crate')
    expect(await readPlacementHelp('initial state')).toBe('Absent')
    await app.editor.selectTool('Eraser')
    await app.editor.click([3, 1])
    expect(describeObjects((await savedMap(app)).objects)).toEqual(['0,3:101'])
  })

  it('erases an object with the eraser', async () => {
    const app = await openTab('Objects')
    await app.editor.selectTool('Eraser')
    await app.editor.click([3, 1])

    expect(describeObjects((await savedMap(app)).objects)).toEqual(['0,3:101'])
  })

  it.each([
    ['a click', [[2, 0]]],
    ['a rectangle', [[1, 0], [3, 0]]],
  ] as const)('erases a tile of the object layer with %s of the eraser', async (_name, [first, ...others]) => {
    const app = await openTab('Objects', {
      data: (data) => {
        data.maps[0].layers.find((layer) => layer.type === 'object')!.tiles = [{ x: 2, y: 0, tilesetId: PROPS_ID, tileIndex: CRATE_TILE }]
      },
    })
    await app.editor.selectTool('Eraser')
    await app.editor.drag(first, ...others)

    const map = await savedMap(app)
    expect(tilesOf(map, 'object')).toEqual([])
    expect(describeObjects(map.objects)).toEqual(VILLAGE_OBJECTS)
  })

  it('erases all objects that overlap the erased rectangle', async () => {
    const app = await openTab('Objects')
    await app.editor.selectTool('Eraser')
    await app.editor.drag([1, 3], [4, 0])

    const map = await savedMap(app)
    expect(map.objects).toEqual([])
    expect(tilesOf(map, 'background')).toEqual(['0,0:10/0', '1,0:10/0'])
  })

  it('erases an object with a right click, without a menu', async () => {
    const app = await openTab('Objects')
    await app.editor.rightClick([3, 1])

    expect(app.editor.hasText('Erase tile')).toBe(false)
    expect(describeObjects((await savedMap(app)).objects)).toEqual(['0,3:101'])
  })

  it('does not change the map with the rectangle tool', async () => {
    const app = await openTab('Objects')
    await app.editor.selectTool('Rect')
    await app.editor.drag([0, 0], [4, 3])
    await app.editor.selectTile(TILE_WITHOUT_OBJECT_TYPE)
    await app.editor.wait(AUTOSAVE_DELAY)

    expect(app.api.calls).toEqual([])
  })
})

describe('TESS-159: listening for the trigger of an event', () => {
  const MISSING = 'Trigger no longer exists'
  const gateEvent = (id: number, mapId: number) => makeEvent(id, 2, 2, { mapId, type: 'trigger', properties: { interaction: { type: 'trigger', triggerId: 'gate' } } })

  /** Selects the crate, which listens for the trigger "gate". */
  async function openListener(events: ReturnType<typeof makeEvent>[]) {
    const app = await openTab('Objects', {
      data: (data) => {
        data.events = events
        defineStates(data, CRATE_TILE, { stateDefs: [{ id: 'closed', name: 'Closed', sprite: { tileIndex: 0 }, collision: 'solid' }] })
        data.maps[0].objects.find((object) => object.id === 'crate-1')!.properties.listener = { triggerId: 'gate', targetStateId: 'closed' }
      },
    })
    await app.editor.selectTool('Select')
    await app.editor.click([3, 1])
    return app
  }

  it('reports the trigger as missing only after its last event is deleted', async () => {
    const { editor } = await openListener([gateEvent(500, VILLAGE_ID)])
    expect(editor.hasText('Listens to trigger')).toBe(true)
    expect(editor.hasText(MISSING)).toBe(false)

    await editor.selectTab('Events')
    await editor.selectTool('Eraser')
    await editor.click([2, 2])
    await editor.wait(100)
    await editor.selectTab('Objects')
    await editor.selectTool('Select')
    await editor.click([3, 1])
    expect(editor.hasText(MISSING)).toBe(true)
  })

  it('ignores the events of another map', async () => {
    const { editor } = await openListener([gateEvent(500, FOREST_ID)])
    expect(editor.hasText(MISSING)).toBe(true)
  })
})

describe('Events tab', () => {
  const returnRoutes = () => [...document.querySelectorAll('[data-testid="return-routes"] [role="img"]')].map((route) => route.getAttribute('aria-label'))

  it('TESS-436: saves a warp across groups, reloads it and only clears it on confirmation', async () => {
    const { editor, api, store } = await openTab('Events', { data: data => {
      data.maps[1].mapGroupId = OVERWORLD_ID
      data.maps.push(makeMap(3, 'Lake', { mapGroupId: OVERWORLD_ID }))
    } })
    const dialog = () => document.querySelector('[role="dialog"]')!
    const pick = () => act(() => {
      dialog().querySelector('canvas')!.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 35, clientY: 70 }))
    })
    await editor.clickButton('Warp')
    await editor.click([1, 1])
    await editor.wait(100)
    expect(editor.property('To')).toContain('Not set')
    await editor.clickButton('Edit destination')
    pick()
    await editor.chooseInDialog('Overworld')
    expect(dialog().textContent).toContain('Choose an arrival tile')
    pick()
    await act(async () => {
      dialog().querySelectorAll('[role="combobox"]')[1].dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    })
    await editor.clickText('Lake (#3)')
    expect(dialog().textContent).toContain('Choose an arrival tile')
    pick()
    await editor.clickButton('Save destination')
    expect(editor.property('To')).toBe('Lakecol 1, row 2')
    await editor.wait(1000)
    const saved = () => api.data.events.find(event => event.x === 1 && event.y === 1)!
    expect(saved()).toMatchObject({ mapId: VILLAGE_ID, properties: {
      activation: 'on_enter', destination: { mapId: 3, x: 1, y: 2 },
    } })
    await act(async () => { store.dispatch(editorApi.util.resetApiState()) })
    await editor.wait(1000)
    await editor.selectTab('Events')
    await editor.selectTool('Select')
    await editor.click([1, 1])
    expect(editor.property('From')).toBe('Village')
    await editor.clickButton('Edit destination')
    expect(dialog().textContent).toContain('Overworld')
    expect(dialog().textContent).toContain('Lake (#3)')
    expect(dialog().textContent).toContain('Arrival: col 1, row 2')
    expect(dialog().querySelector('[aria-label="Selected arrival tile"]')).not.toBeNull()
    await editor.clickButton('Clear destination')
    await editor.clickButton('Cancel')
    expect(editor.property('To')).toBe('Lakecol 1, row 2')
    await editor.clickButton('Edit destination')
    await editor.clickButton('Clear destination')
    await editor.clickButton('Save destination')
    await editor.wait(1000)
    expect(saved().properties.destination).toBeUndefined()
    expect(saved().properties.activation).toBe('on_enter')
  })

  it('TESS-430: places Game End and reloads the edited victory message', async () => {
    const { editor, api, store } = await openTab('Events')
    await editor.clickButton('Game End')
    await editor.click([1, 1])
    await editor.wait(100)
    const victoryMessage = 'You saved the village!\nWelcome home.'
    await editor.typeInto('Victory message', victoryMessage)
    await editor.wait(1000)
    expect(api.data.events.find(event => event.type === 'game_end')).toMatchObject({
      name: 'Game End', x: 1, y: 1, properties: { activation: 'on_enter', victoryMessage },
    })
    await act(async () => { store.dispatch(editorApi.util.resetApiState()) })
    await editor.wait(1000)
    await editor.selectTab('Events')
    await editor.selectTool('Select')
    await editor.click([1, 1])
    expect(editor.fieldValue('Victory message')).toBe(victoryMessage)
  })

  it('TESS-48: places one event with one click of the brush', async () => {
    const app = await openTab('Events')
    await app.editor.clickButton('Checkpoint')
    await app.editor.click([1, 1])
    await app.editor.wait(100)

    const event = { name: 'checkpoint', x: 1, y: 1, type: 'checkpoint', iconTile: null, properties: { activation: 'on_enter' } }
    expect(app.api.requests('POST /api/maps/1/events')).toEqual([event])
    expect(app.api.data.events).toHaveLength(2)
  })

  it('TESS-439: keeps a bidirectional warp after reloading, and its return route follows every change', async () => {
    const { editor, api, store } = await openTab('Events', { data: data => { data.events = [] } })
    const pick = (x: number, y: number) => act(() => {
      document.querySelector('[role="dialog"] canvas')!.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x * 32 + 5, clientY: y * 32 + 5 }))
    })
    const option = () => document.querySelector<HTMLInputElement>('[role="dialog"] input[type="checkbox"]')!
    const toggle = () => act(() => { option().click() })
    const properties = () => api.data.events[0].properties
    const save = async () => {
      await editor.clickButton('Save destination')
      await editor.wait(1000)
    }
    await editor.clickButton('Warp')
    await editor.click([1, 1])
    await editor.wait(100)
    await editor.clickButton('Edit destination')
    expect(option().checked).toBe(false)
    pick(3, 2)
    toggle()
    await save()
    expect(properties()).toEqual({ activation: 'on_enter', destination: { mapId: VILLAGE_ID, x: 3, y: 2 }, bidirectional: true })
    expect(api.data.events).toHaveLength(1)

    await act(async () => { store.dispatch(editorApi.util.resetApiState()) })
    await editor.wait(1000)
    await editor.selectTab('Events')
    expect(editor.hasText('col 3, row 2 · To warp, col 1, row 1')).toBe(true)
    expect(returnRoutes()).toEqual(['Return route at 3, 2'])
    await editor.clickText('Return to Village')
    await editor.clickButton('Open source warp')
    expect(editor.property('Direction')).toBe('Both waysReturns by entering the arrival tile.')

    await editor.clickButton('Edit destination')
    expect(option().checked).toBe(true)
    pick(2, 3)
    await save()
    expect(editor.hasText('col 2, row 3 · To warp, col 1, row 1')).toBe(true)
    expect(editor.hasText('col 3, row 2 · To warp, col 1, row 1')).toBe(false)
    expect(returnRoutes()).toEqual(['Return route at 2, 3'])

    await editor.clickButton('Edit destination')
    toggle()
    await save()
    expect(properties()).toEqual({ activation: 'on_enter', destination: { mapId: VILLAGE_ID, x: 2, y: 3 } })
    expect(editor.hasText('Return to Village')).toBe(false)
    expect(returnRoutes()).toEqual([])

    await editor.clickButton('Edit destination')
    toggle()
    await save()
    await editor.clickButton('Edit destination')
    await editor.clickButton('Clear destination')
    await save()
    expect(properties()).toEqual({ activation: 'on_enter' })
    expect(editor.hasText('Return to Village')).toBe(false)
    expect(returnRoutes()).toEqual([])
  })

  it('TESS-506: tells the position of a warp only once, and only if both ends are on the same map', async () => {
    const { editor } = await openTab('Events', { data: (data) => { data.events = [makeEvent(500, 2, 2, { properties: { destination: { mapId: VILLAGE_ID, x: 0, y: 1 } } })] } })
    await editor.selectTool('Select')
    await editor.click([2, 2])
    expect([editor.property('From'), editor.property('To')]).toEqual(['Villagecol 2, row 2', 'Villagecol 0, row 1'])
  })

  describe('TESS-445: return routes on the map', () => {
    const warp = makeEvent(500, 2, 2, { properties: { destination: { mapId: FOREST_ID, x: 1, y: 2 }, bidirectional: true } })
    const sign = makeEvent(501, 1, 2, { mapId: FOREST_ID, name: 'sign', type: 'message', properties: { text: 'Hi' } })

    async function openForest(events: MapEvent[]) {
      const app = await openTab('Events', { data: data => { data.events = events } })
      await app.editor.clickText('Forest')
      await app.editor.wait(1000)
      await app.editor.selectTool('Select')
      return app
    }

    it('shows, selects and explains the route of a warp on another map, and opens the warp', async () => {
      const { api, editor } = await openForest([warp])
      expect(returnRoutes()).toEqual(['Return route at 1, 2'])
      await editor.click([1, 2])
      expect(editor.hasText('Return route')).toBe(true)
      expect([editor.property('Leads to'), editor.property('Runs')]).toEqual(['Villagecol 2, row 2', 'With the action key'])
      expect([editor.hasButton('Edit destination'), editor.hasButton('Delete event')]).toEqual([false, false])

      await editor.clickButton('Open source warp')
      await editor.wait(1000)
      expect([editor.property('From'), editor.property('To')]).toEqual(['Village', 'Forestcol 1, row 2'])
      expect(returnRoutes()).toEqual([])
      expect(api.data.events).toEqual([warp])
    })

    it('reaches a placed event and the route on the same tile, with the mouse and from the inspector', async () => {
      const { editor } = await openForest([warp, sign])
      const shown = () => (editor.hasButton('Open source warp') ? 'route' : document.querySelector('textarea') ? 'sign' : null)
      await editor.click([1, 2])
      expect(shown()).toBe('sign')
      await editor.click([1, 2])
      expect(shown()).toBe('route')
      await editor.click([1, 2])
      expect(shown()).toBe('sign')
      await editor.clickButton('Return route')
      expect(shown()).toBe('route')
      await editor.clickButton('sign')
      expect(shown()).toBe('sign')
      await editor.click([4, 0])
      expect(shown()).toBeNull()
    })

    it.each(['Eraser', 'Erase tile'])('erases only the placed event with "%s"', async (action) => {
      const { api, editor } = await openForest([warp, sign])
      for (let time = 0; time < 2; time += 1) {
        if (action === 'Eraser') {
          await editor.selectTool('Eraser')
          await editor.click([1, 2])
        } else {
          await editor.rightClick([1, 2])
          await editor.clickMenuItem('Erase tile')
        }
        await editor.wait(1000)
      }
      expect(api.data.events).toEqual([warp])
      expect(returnRoutes()).toEqual(['Return route at 1, 2'])
    })

    it('places an event on the arrival tile and keeps the route', async () => {
      const { api, editor } = await openForest([warp])
      await editor.selectTool('Brush')
      await editor.clickButton('Checkpoint')
      await editor.click([1, 2])
      await editor.wait(1000)
      expect(api.data.events.map(({ mapId, type }) => [mapId, type])).toEqual([[VILLAGE_ID, 'warp'], [FOREST_ID, 'checkpoint']])
      expect(returnRoutes()).toEqual(['Return route at 1, 2'])
    })

    it('disappears with its source', async () => {
      const { api, editor } = await openForest([warp, sign])
      await editor.clickText('Village')
      await editor.wait(1000)
      await editor.selectTool('Eraser')
      await editor.click([2, 2])
      await editor.wait(1000)
      expect(api.data.events).toEqual([sign])
      await editor.clickText('Forest')
      await editor.wait(1000)
      expect([editor.hasText('sign'), editor.hasText('Return to Village')]).toEqual([true, false])
      expect(returnRoutes()).toEqual([])
    })

    it('follows a change of the source that could not be saved', async () => {
      const { api, editor } = await openTab('Events', { data: data => { data.events = [warp] } })
      api.when('PUT /api/events/500', { status: 400 })
      await editor.selectTool('Select')
      await editor.click([2, 2])
      await editor.clickButton('Edit destination')
      await act(async () => { document.querySelector<HTMLInputElement>('[role="dialog"] input[type="checkbox"]')!.click() })
      await editor.clickButton('Save destination')
      await editor.wait(1000)
      await editor.click([4, 0])
      await editor.clickText('Forest')
      await editor.wait(1000)
      expect(api.data.events[0].properties.bidirectional).toBe(true)
      expect(returnRoutes()).toEqual([])
    })

    it('is shown only in the Events tab, and not for an arrival outside of the map', async () => {
      const outside = makeEvent(502, 3, 3, { properties: { destination: { mapId: FOREST_ID, x: 40, y: 2 }, bidirectional: true } })
      const { editor } = await openForest([warp, outside])
      expect(returnRoutes()).toEqual(['Return route at 1, 2'])
      await editor.selectTab('Background')
      expect(returnRoutes()).toEqual([])
    })
  })

  it('TESS-445: shows the same warp icon in the palette, the inspector and the Events list', async () => {
    const { editor } = await openTab('Events')
    await editor.selectTool('Select')
    await editor.click([2, 2])
    expect(document.querySelectorAll('[data-testid="CycloneRoundedIcon"]')).toHaveLength(3)
    expect(document.querySelector('[data-testid="CodeIcon"]')).toBeNull()
  })

  it('creates an event of each type with default properties and selects it', async () => {
    const app = await openTab('Events')
    const types = [
      ['Warp', {}],
      ['Checkpoint', { activation: 'on_enter' }],
      ['Trigger', { interaction: { type: 'trigger', triggerId: '' } }],
      ['Message', { text: '' }],
    ] as const
    for (const [index, [label, properties]] of types.entries()) {
      const [x, y] = [index % 5, Math.floor(index / 5)]
      await app.editor.clickButton(label)
      await app.editor.press([x, y])
      await app.editor.release()
      await app.editor.wait(100)

      const type = label.toLowerCase()
      expect(app.api.requests('POST /api/maps/1/events').at(-1)).toEqual({ name: type, x, y, type, iconTile: null, properties })
      expect(app.editor.selectedCell()).toBe(`${x}, ${y}`)
    }
    expect(app.api.requests('POST /api/maps/1/events')).toHaveLength(types.length)
  })

  it.each(['Brush', 'Select'] as const)('selects an existing event with the %s tool', async (tool) => {
    const app = await openTab('Events')
    await app.editor.selectTool(tool)
    await app.editor.click([2, 2])
    expect([app.editor.selectedCell(), app.editor.hasText('col 2, row 2')]).toEqual(['2, 2', false])

    await app.editor.click([0, 1])
    expect([app.editor.selectedCell(), app.editor.hasText('Select an event to edit it.')]).toEqual([null, true])
    expect(app.api.calls).toEqual([])
  })

  it('TESS-48: deletes an event once with one click of the eraser', async () => {
    const app = await openTab('Events')
    await app.editor.selectTool('Eraser')
    await app.editor.click([2, 2])
    await app.editor.wait(100)

    expect(app.api.data.events).toEqual([])
    expect(app.api.requests('DELETE /api/events/500')).toHaveLength(1)
  })

  it('deletes all events in the erased rectangle', async () => {
    const app = await openTab('Events', { data: (data) => { data.events.push(makeEvent(501, 3, 3), makeEvent(502, 0, 0)) } })
    await app.editor.selectTool('Eraser')
    await app.editor.drag([4, 3], [2, 2])
    await app.editor.wait(100)

    expect(app.api.data.events.map((event) => event.id)).toEqual([502])
    expect(app.api.saves(VILLAGE_ID)).toHaveLength(0)
  })

  it('deletes an event from the inspector', async () => {
    const app = await openTab('Events')
    await app.editor.clickButton('Delete event')
    await app.editor.wait(100)

    expect(app.api.data.events).toEqual([])
    expect(app.editor.hasText('Events (0)')).toBe(true)
  })

  it('does nothing with the rectangle tool', async () => {
    const app = await openTab('Events')
    await app.editor.clickButton('Checkpoint')
    await app.editor.selectTool('Rect')
    await app.editor.drag([0, 0], [4, 3])
    await app.editor.wait(AUTOSAVE_DELAY)

    expect(app.api.calls).toEqual([])
  })
})

describe('TESS-424: placed events', () => {
  const item = { type: 'item', itemType: 'small_key', amount: 1, consume: true }
  const PLACED = [
    makeEvent(500, 0, 0, { name: 'vault', type: 'trigger', properties: { interaction: { ...item, triggerId: 'open' }, note: 'kept' } }),
    makeEvent(501, 1, 0, { name: 'lever', type: 'trigger', iconTile: { tilesetId: PROPS_ID, tileIndex: 1 }, properties: {} }),
    makeEvent(502, 2, 0, { name: 'elder', type: 'message', properties: { text: 'Hi' } }),
    makeEvent(503, 3, 0, { name: 'well', type: 'checkpoint', properties: { activation: 'on_enter' } }),
    makeEvent(504, 4, 0, { name: 'portal', type: 'warp', properties: { destination: { mapId: FOREST_ID, x: 1, y: 1 } } }),
    makeEvent(505, 0, 1, { name: 'bell', type: 'sound', properties: { activation: 'on_enter', sound: { action: 'effect' } } }),
    makeEvent(506, 1, 1, { name: 'goal', type: 'game_end', properties: { activation: 'on_enter', victoryMessage: 'Done' } }),
  ]
  const openPlaced = () => openTab('Events', { data: (data) => { data.events = structuredClone(PLACED) } })

  it('have no retired types in the palette', async () => {
    const { editor } = await openTab('Events', { data: (data) => { data.events = [] } })
    const offered = ['Warp', 'Trigger', 'Checkpoint', 'Message', 'Door', 'Item', 'NPC', 'Teleport', 'Script', 'Custom'].filter((label) => editor.hasButton(label))
    expect(offered).toEqual(['Warp', 'Trigger', 'Checkpoint', 'Message'])
  })

  it('stay as they are when something else is edited, saved and reloaded', async () => {
    const { api, editor, store } = await openPlaced()
    await editor.selectTab('Background')
    await editor.selectTile(1)
    await editor.click([1, 2])
    await editor.wait(AUTOSAVE_DELAY + 100)
    expect(api.saves(VILLAGE_ID)).toHaveLength(1)
    expect(api.data.events).toEqual(PLACED)

    await act(async () => { store.dispatch(editorApi.util.resetApiState()) })
    await editor.wait(1000)
    await editor.selectTab('Events')
    for (const { name } of PLACED) expect(editor.hasText(name), name).toBe(true)
    expect(api.data.events).toEqual(PLACED)
  })

  it('can be edited, and keep their type and all other data', async () => {
    const { api, editor } = await openPlaced()
    await editor.selectTool('Select')
    await editor.click([0, 0])
    await editor.typeInto('Fire trigger ID', 'gate')
    await editor.wait(1000)

    const [vault, ...others] = PLACED
    const { name, x, y, type, iconTile, properties } = vault
    const changed = { name, x, y, type, iconTile, properties: { ...properties, interaction: { ...item, triggerId: 'gate' } } }
    expect(api.requests('PUT /api/events/500')).toEqual([changed])
    expect(api.data.events[0]).toMatchObject(changed)
    expect(api.data.events.slice(1)).toEqual(others)
  })
})

describe('TESS-158: editing an event', () => {
  const SAVE_DELAY = 500
  const TRIGGER_ID = 'Fire trigger ID'
  const triggerEvent = (id: number, x: number, y: number, triggerId: string) => (
    makeEvent(id, x, y, { type: 'trigger', properties: { interaction: { type: 'trigger', triggerId } } })
  )

  /** Opens event 500 at (2,2) in the inspector. Event 501 is at (3,3). */
  async function openEvent() {
    const app = await openTab('Events', { data: (data) => { data.events = [triggerEvent(500, 2, 2, 'a'), triggerEvent(501, 3, 3, 'b')] } })
    await app.editor.selectTool('Select')
    await app.editor.click([2, 2])
    return {
      ...app,
      sentTriggers: (id: number) => app.api.requests<{ properties: { interaction: { triggerId: string } } }>(`PUT /api/events/${id}`)
        .map((body) => body.properties.interaction.triggerId),
    }
  }

  it('saves only the last of several quick changes', async () => {
    const { editor, sentTriggers } = await openEvent()
    await editor.typeInto(TRIGGER_ID, 'x')
    await editor.wait(300)
    await editor.typeInto(TRIGGER_ID, 'xy')
    await editor.wait(SAVE_DELAY - 1)
    expect(sentTriggers(500)).toEqual([])
    await editor.wait(1)
    expect(sentTriggers(500)).toEqual(['xy'])
    await editor.wait(5000)
    expect(sentTriggers(500)).toEqual(['xy'])
    expect(editor.fieldValue(TRIGGER_ID)).toBe('xy')
  })

  it('does not send the object type of an old event, because the API rejects it', async () => {
    const app = await openTab('Events', {
      data: (data) => { data.events = [{ ...triggerEvent(500, 2, 2, 'a'), objectTypeId: '100' }] },
    })
    await app.editor.selectTool('Select')
    await app.editor.click([2, 2])
    await app.editor.typeInto(TRIGGER_ID, 'x')
    await app.editor.wait(SAVE_DELAY)

    const [body, ...others] = app.api.requests('PUT /api/events/500')
    expect(others).toEqual([])
    expect(body).not.toHaveProperty('objectTypeId')
  })

  it('saves a pending change when the event is deselected, and does not select it again', async () => {
    const { api, editor, sentTriggers } = await openEvent()
    api.when('PUT /api/events/500', { delay: 300 })
    await editor.typeInto(TRIGGER_ID, 'x')
    await editor.click([0, 0])
    expect(sentTriggers(500)).toEqual(['x'])

    await editor.wait(5000)
    expect(sentTriggers(500)).toEqual(['x'])
    expect(editor.hasText('Select an event to edit it.')).toBe(true)

    await editor.click([2, 2])
    expect(editor.fieldValue(TRIGGER_ID)).toBe('x')
  })

  it('saves quick changes of two events separately, and keeps the second one selected', async () => {
    const { api, editor, sentTriggers } = await openEvent()
    api.when('PUT /api/events/500', { delay: 1000 })
    await editor.typeInto(TRIGGER_ID, 'x')
    await editor.click([3, 3])
    expect(editor.fieldValue(TRIGGER_ID)).toBe('b')
    await editor.typeInto(TRIGGER_ID, 'y')
    await editor.wait(5000)

    expect(sentTriggers(500)).toEqual(['x'])
    expect(sentTriggers(501)).toEqual(['y'])
    expect(editor.selectedCell()).toBe('3, 3')
    expect(editor.fieldValue(TRIGGER_ID)).toBe('y')
  })

  it('saves a pending change to its own map when another map is opened', async () => {
    const { api, editor, sentTriggers } = await openEvent()
    api.when('PUT /api/events/500', { delay: 300 })
    await editor.typeInto(TRIGGER_ID, 'x')
    await editor.clickText('Forest')
    await editor.wait(5000)
    expect(sentTriggers(500)).toEqual(['x'])

    await editor.clickText('Village')
    await editor.wait(500)
    await editor.click([2, 2])
    expect(editor.fieldValue(TRIGGER_ID)).toBe('x')
  })

  it('keeps what is typed while the previous change is saved', async () => {
    const { api, editor, sentTriggers } = await openEvent()
    api.when('PUT /api/events/500', { delay: 700 })
    await editor.typeInto(TRIGGER_ID, 'x')
    await editor.wait(SAVE_DELAY + 100)
    api.when('PUT /api/events/500', {})
    await editor.typeInto(TRIGGER_ID, 'xy')
    await editor.wait(SAVE_DELAY + 50)
    expect(sentTriggers(500)).toEqual(['x'])
    expect(editor.fieldValue(TRIGGER_ID)).toBe('xy')

    await editor.wait(5000)
    expect(sentTriggers(500)).toEqual(['x', 'xy'])
    expect(editor.fieldValue(TRIGGER_ID)).toBe('xy')
    expect(api.data.events[0].properties).toEqual({ interaction: { type: 'trigger', triggerId: 'xy' } })
  })
})

describe('TESS-243: event changes that are not stored', () => {
  const SAVE_DELAY = 500
  const TRIGGER_ID = 'Fire trigger ID'
  const UPDATE = 'PUT /api/events/500'
  const CREATE = 'POST /api/maps/1/events'
  const DELETE = 'DELETE /api/events/500'
  const alert = () => document.querySelector('[role="alert"]')?.textContent ?? null

  async function openEvent() {
    const app = await openTab('Events', {
      data: (data) => { data.events = [makeEvent(500, 2, 2, { name: 'gate', type: 'trigger', properties: { interaction: { type: 'trigger', triggerId: 'a' } } })] },
    })
    await app.editor.selectTool('Select')
    await app.editor.click([2, 2])
    const storedTrigger = () => (app.api.data.events[0].properties.interaction as { triggerId: string }).triggerId
    return { ...app, storedTrigger }
  }

  async function closeTab() {
    const event = new Event('beforeunload', { cancelable: true })
    await act(async () => { window.dispatchEvent(event) })
    return event.defaultPrevented ? 'asks' : 'closes'
  }

  it('reports a failed change, keeps it and repeats it until it succeeds', async () => {
    const { api, editor, storedTrigger } = await openEvent()
    api.when(UPDATE, { status: 500 })
    await editor.typeInto(TRIGGER_ID, 'x')
    expect(editor.hasText('Saving…')).toBe(true)
    await editor.wait(SAVE_DELAY + 100)
    expect(alert()).toContain('Changes to event "gate" are not saved')

    // The change is still there after the event was deselected.
    await editor.click([0, 0])
    await editor.click([2, 2])
    expect(editor.fieldValue(TRIGGER_ID)).toBe('x')

    api.when(UPDATE, {})
    await editor.wait(2000)
    expect(storedTrigger()).toBe('x')
    expect(api.requests(UPDATE)).toHaveLength(2)
    expect(alert()).toBeNull()
    expect(editor.hasText('Saved')).toBe(true)
    expect(editor.fieldValue(TRIGGER_ID)).toBe('x')
  })

  it('repeats a rejected change only on request', async () => {
    const { api, editor, storedTrigger } = await openEvent()
    api.when(UPDATE, { status: 400 })
    await editor.typeInto(TRIGGER_ID, 'x')
    await editor.wait(100_000)
    expect(api.requests(UPDATE)).toHaveLength(1)

    api.when(UPDATE, {})
    await editor.clickButton('Save again')
    await editor.wait(100)
    expect(storedTrigger()).toBe('x')
    expect(alert()).toBeNull()
  })

  it('does not show the old value when the event list is reloaded late', async () => {
    const { api, editor } = await openEvent()
    api.when('GET /api/maps/1/events', { delay: 2000 })
    await editor.typeInto(TRIGGER_ID, 'x')
    for (let time = 0; time < 4000; time += 100) {
      await editor.wait(100)
      expect(editor.fieldValue(TRIGGER_ID), `after ${time + 100} ms`).toBe('x')
    }
  })

  it('reports an event that could not be created, and creates it only on request', async () => {
    const { api, editor } = await openTab('Events', { data: (data) => { data.events = [] } })
    api.when(CREATE, { status: 500 })
    await editor.clickButton('Checkpoint')
    await editor.click([1, 1])
    await editor.wait(100_000)
    expect(alert()).toContain('Changes to event "checkpoint" are not saved')
    expect(api.requests(CREATE)).toHaveLength(1)

    api.when(CREATE, {})
    await editor.clickButton('Save again')
    await editor.wait(100)
    expect(api.data.events.map(({ x, y, type }) => [x, y, type])).toEqual([[1, 1, 'checkpoint']])
    expect(alert()).toBeNull()
  })

  it('places one event when a failed cell is clicked again', async () => {
    const { api, editor } = await openTab('Events', { data: (data) => { data.events = [] } })
    api.when(CREATE, { status: 500 })
    await editor.clickButton('Checkpoint')
    await editor.click([1, 1])
    await editor.wait(100)
    api.when(CREATE, {})
    await editor.click([1, 1])
    await editor.wait(100)
    expect(api.data.events).toHaveLength(1)
    expect(alert()).toBeNull()
    expect(editor.selectedCell()).toBe('1, 1')
  })

  it.each([
    ['the eraser', async (editor: Editor) => {
      await editor.selectTool('Eraser')
      await editor.click([2, 2])
    }],
    ['the inspector', (editor: Editor) => editor.clickButton('Delete event')],
  ])('reports and repeats a failed deletion with %s', async (_name, remove) => {
    const { api, editor } = await openEvent()
    api.when(DELETE, { status: 500 })
    await remove(editor)
    await editor.wait(100)
    expect(alert()).toContain('Changes to event "gate" are not saved')
    expect(api.data.events).toHaveLength(1)

    api.when(DELETE, {})
    await editor.clickButton('Save again')
    await editor.wait(100)
    expect(api.data.events).toEqual([])
    expect(alert()).toBeNull()
  })

  it('does not report the deletion of an event that is already gone', async () => {
    const { api, editor } = await openEvent()
    api.data.events = []
    await editor.clickButton('Delete event')
    await editor.wait(100)
    expect(alert()).toBeNull()
  })

  it('does not send a pending change of a deleted event', async () => {
    const { api, editor } = await openEvent()
    await editor.typeInto(TRIGGER_ID, 'x')
    await editor.clickButton('Delete event')
    await editor.wait(5000)
    expect(api.requests(UPDATE)).toEqual([])
    expect(api.data.events).toEqual([])
    expect(alert()).toBeNull()
  })

  it('names the map and the number of events together', async () => {
    const { api, editor } = await openEvent()
    api.data.events.push(makeEvent(501, 3, 3))
    api.when(CREATE, { status: 500 })
    api.when(UPDATE, { status: 400 })
    api.when('PUT /api/maps/1', { status: 400 })
    await editor.typeInto(TRIGGER_ID, 'x')
    await editor.selectTool('Brush')
    await editor.clickButton('Checkpoint')
    await editor.click([1, 1])
    await editor.selectTab('Background')
    await editor.selectTile(1)
    await editor.click([0, 0])
    await editor.wait(AUTOSAVE_DELAY + 100)
    expect(alert()).toContain('Changes to "Village" and 2 events are not saved')
  })

  it('forgets changes to the events of a deleted map', async () => {
    const { api, editor } = await openEvent()
    api.when(UPDATE, { status: 400 })
    await editor.typeInto(TRIGGER_ID, 'x')
    await editor.wait(SAVE_DELAY + 100)
    expect(alert()).not.toBeNull()
    await editor.openMenu('Maps', 'Delete Map')
    await editor.clickButton('Delete map')
    await editor.wait(1000)
    expect(alert()).toBeNull()
    expect(await closeTab()).toBe('closes')
  })

  it('stores a pending change before logging out', async () => {
    const { api, editor, store, storedTrigger } = await openEvent()
    api.when(UPDATE, { delay: 1000 })
    await editor.typeInto(TRIGGER_ID, 'x')
    await editor.clickButton('T')
    await editor.clickMenuItem('Logout')
    expect(store.getState().auth.token).not.toBeNull()
    await editor.wait(1500)
    expect(store.getState().auth.token).toBeNull()
    expect(storedTrigger()).toBe('x')
    expect(api.requests(UPDATE)).toHaveLength(1)
  })

  it('stores a pending change when the project is closed', async () => {
    const { api, editor, storedTrigger } = await openEvent()
    await editor.typeInto(TRIGGER_ID, 'x')
    await editor.openMenu('Project', 'Close Project')
    await editor.wait(5000)
    expect(storedTrigger()).toBe('x')
    expect(api.requests(UPDATE)).toHaveLength(1)
  })

  it('asks before the tab is closed only while a change is not stored', async () => {
    const { api, editor } = await openEvent()
    expect(await closeTab()).toBe('closes')
    await editor.typeInto(TRIGGER_ID, 'x')
    expect(await closeTab()).toBe('asks')
    expect(api.requests(UPDATE)).toHaveLength(1)
    await editor.wait(1000)
    expect(await closeTab()).toBe('closes')

    api.when(UPDATE, { status: 400 })
    await editor.typeInto(TRIGGER_ID, 'y')
    await editor.wait(5000)
    expect(await closeTab()).toBe('asks')
  })
})
