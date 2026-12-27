// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider, useSelector } from 'react-redux'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { setCredentials } from '../../../auth/model/authSlice'
import { FOREST_ID, makeComposedTileset, makeEditorData, makeEvent, makeTileGroup, PROJECT_ID, PROPS_ID, TERRAIN_ID, VILLAGE_ID, type EditorData } from '../../__tests__/harness/fixtures'
import { createMockApi, TEST_TOKEN, TEST_USER } from '../../__tests__/harness/mockApi'
import { createTestStore } from '../../__tests__/harness/renderEditor'
import {
  selectActiveMapId,
  selectActiveProjectId,
  selectSelectedEventId,
  setActiveMapId,
  setActiveProjectId,
  setActiveTilesetId,
  setSelectedCell,
  setSelectedEventId,
  setSelectedEventTypeForPlacement,
  setSelectedObjectId,
  setSelectedTileIndex,
  setTemporaryEntryPoint,
} from '../../model/editorSlice'
import type { DrawMode, EditorTab, ObjectTypeRequest, TileMetadata } from '../../model/types'
import { useEventSaves } from '../useEventSaves'
import { useMapAutosave } from '../useMapAutosave'
import { useMapPainter } from '../useMapPainter'

const TILE_WITHOUT_TYPE = 2
const CREATE_TYPE = 'POST /api/projects/1/object-types'
const CREATE_EVENT = 'POST /api/maps/1/events'
const VILLAGE_OBJECTS = ['3,1:100', '0,3:101']

/** The painter with the real saving of maps and events, without the canvas. */
async function renderPlacement({ tab = 'objects', tool = 'single', data: changeData, mapId = VILLAGE_ID }: {
  tab?: EditorTab
  tool?: DrawMode
  data?: (data: EditorData) => void
  mapId?: number | null
} = {}) {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const data = makeEditorData()
  changeData?.(data)
  const api = createMockApi(data)
  vi.stubGlobal('fetch', api.fetch)
  const { events, tilesets } = data
  const objectTypes = [...data.objectTypes]
  const environmentTilesets = tilesets.filter((tileset) => tileset.assetType === 'environment')
  const store = createTestStore()
  store.dispatch(setCredentials({ token: TEST_TOKEN, user: TEST_USER }))
  store.dispatch(setActiveProjectId(PROJECT_ID))
  store.dispatch(setActiveMapId(mapId))
  store.dispatch(setActiveTilesetId(PROPS_ID))

  let current: { autosave: ReturnType<typeof useMapAutosave>; painter: ReturnType<typeof useMapPainter> }
  function Probe() {
    const autosave = useMapAutosave(useSelector(selectActiveMapId))
    const { createEvent, deleteEvent } = useEventSaves(events, useSelector(selectSelectedEventId))
    const painter = useMapPainter({
      draftMap: autosave.draftMap, onUpdateDraftMap: autosave.setDraftMap, flushDraft: autosave.flushDraft,
      events, createEvent, placeGameStart: () => {}, deleteEvent, serverObjectTypes: objectTypes, enemyTypes: [], environmentTilesets,
      activeProjectId: useSelector(selectActiveProjectId),
    })
    // Hands the latest result to the test.
    current = { autosave, painter }
    return null
  }

  const wait = async (ms: number) => {
    for (let passed = 0; passed < ms; passed += 10) await act(async () => { await vi.advanceTimersByTimeAsync(10) })
  }
  const root = createRoot(document.createElement('div'))
  onTestFinished(async () => {
    await act(async () => root.unmount())
    await vi.advanceTimersByTimeAsync(3000)
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  await act(async () => { root.render(createElement(Provider, { store, children: createElement(Probe) })) })
  const run = (action: (painter: ReturnType<typeof useMapPainter>) => void) => act(async () => action(current.painter))
  await run((painter) => painter.setDrawMode(tool))
  await run((painter) => painter.handleSelectTab(tab))
  await wait(1000)
  api.calls.length = 0

  return {
    api,
    run,
    wait,
    dispatch: (...actions: Array<Parameters<typeof store.dispatch>[0]>) => act(async () => { for (const action of actions) store.dispatch(action) }),
    state: () => store.getState().editor,
    painter: () => current.painter,
    draft: () => current.autosave.draftMap!,
    objects: () => current.autosave.draftMap!.objects.map((object) => `${object.x},${object.y}:${object.objectTypeId}`),
    click: async (x: number, y: number) => {
      await run((painter) => painter.handleAreaSelectionStart(x, y))
      await act(async () => {
        current.painter.handleAreaSelectionEnd(x, y)
        window.dispatchEvent(new MouseEvent('mouseup'))
      })
    },
  }
}

describe('placing a tile without an object type', () => {
  async function startPlacing() {
    const app = await renderPlacement()
    app.api.when(CREATE_TYPE, { delay: 500 })
    await app.dispatch(setSelectedTileIndex(TILE_WITHOUT_TYPE))
    await app.click(1, 2)
    expect(app.objects()).toEqual(VILLAGE_OBJECTS)
    return app
  }

  it('places and selects the object when the type is created, and keeps the type chosen', async () => {
    const app = await startPlacing()
    await app.wait(600)
    const placed = app.draft().objects.at(-1)!
    expect(app.objects()).toEqual([...VILLAGE_OBJECTS, `1,2:${placed.objectTypeId}`])
    expect(app.state()).toMatchObject({ selectedObjectId: placed.id, selectedTileIndex: null, selectedCell: null })
    expect(app.painter().selectedObjectTypeId).toBe(placed.objectTypeId)
    expect(app.painter().objectTypes.map((type) => type.id)).toEqual(['100', '101', placed.objectTypeId])

    await app.click(2, 2)
    expect(app.objects()).toHaveLength(4)
    expect(app.api.requests(CREATE_TYPE)).toHaveLength(1)
  })

  it('changes neither the map nor the selection after another map was opened', async () => {
    const app = await startPlacing()
    await app.dispatch(setActiveMapId(FOREST_ID))
    await app.wait(100)
    await app.dispatch(setSelectedCell({ x: 0, y: 0 }), setSelectedTileIndex(1))
    await app.wait(2000)

    expect(app.objects()).toEqual([])
    expect(app.api.calls.filter((call) => call.method === 'PUT')).toEqual([])
    expect(app.state()).toMatchObject({ selectedCell: { x: 0, y: 0 }, selectedTileIndex: 1, selectedObjectId: null })
    expect(app.painter().selectedObjectTypeId).toBeNull()
  })

  it('places the object after the tab was changed, and keeps the tile chosen there', async () => {
    const app = await startPlacing()
    await app.run((painter) => painter.handleSelectTab('background'))
    await app.dispatch(setSelectedTileIndex(1))
    await app.wait(600)

    expect(app.objects()).toHaveLength(3)
    expect(app.state()).toMatchObject({ activeTab: 'background', selectedTileIndex: 1, selectedObjectId: null })
    expect(app.painter().selectedObjectTypeId).toBeNull()
  })

  it('does not add the type to the list of another project', async () => {
    const app = await startPlacing()
    await app.dispatch(setActiveProjectId(2))
    expect(app.painter().objectTypes).toHaveLength(2)
    await app.wait(600)
    expect(app.api.requests(CREATE_TYPE)).toHaveLength(1)
    expect(app.painter().objectTypes).toHaveLength(2)
  })

  it('keeps the chosen tile when the type cannot be created', async () => {
    const app = await renderPlacement()
    app.api.when(CREATE_TYPE, { status: 500 })
    await app.dispatch(setSelectedTileIndex(TILE_WITHOUT_TYPE))
    await app.click(1, 2)
    await app.wait(100)

    expect(app.objects()).toEqual(VILLAGE_OBJECTS)
    expect(app.state().selectedTileIndex).toBe(TILE_WITHOUT_TYPE)
    expect(app.painter().objectTypes).toHaveLength(2)
  })
})

describe('missing selections on the Objects tab', () => {
  it.each([
    ['project', setActiveProjectId(null)],
    ['tileset', setActiveTilesetId(null)],
  ])('creates and places nothing without a %s', async (_name, remove) => {
    const app = await renderPlacement()
    await app.dispatch(remove, setActiveMapId(VILLAGE_ID), setSelectedTileIndex(TILE_WITHOUT_TYPE))
    await app.wait(1000)
    await app.click(1, 2)
    await app.wait(100)

    expect(app.api.requests(CREATE_TYPE)).toEqual([])
    expect(app.objects()).toEqual(VILLAGE_OBJECTS)
    expect(app.state().selectedTileIndex).toBe(TILE_WITHOUT_TYPE)
  })

  it('selects the object in the cell when the chosen type no longer exists', async () => {
    const app = await renderPlacement()
    await app.run((painter) => painter.setSelectedObjectTypeId('999'))
    await app.click(1, 3)
    expect(app.state().selectedObjectId).toBe('table-1')
    await app.click(4, 0)
    expect(app.state().selectedObjectId).toBeNull()
    expect(app.objects()).toEqual(VILLAGE_OBJECTS)
  })

  it('prefers the chosen type to the chosen tile', async () => {
    const app = await renderPlacement()
    await app.run((painter) => painter.setSelectedObjectTypeId('101'))
    await app.dispatch(setSelectedTileIndex(TILE_WITHOUT_TYPE))
    await app.click(1, 1)
    expect(app.objects()).toEqual([...VILLAGE_OBJECTS, '1,1:101'])
    expect(app.api.requests(CREATE_TYPE)).toEqual([])
  })

  it('does nothing with the brush while no map is open', async () => {
    const app = await renderPlacement({ mapId: null })
    await app.dispatch(setSelectedObjectId('any'), setSelectedTileIndex(TILE_WITHOUT_TYPE))
    await app.click(1, 1)
    expect(app.api.requests(CREATE_TYPE)).toEqual([])
    expect(app.state().selectedObjectId).toBe('any')
  })
})

describe('select tool on the Objects tab', () => {
  const withObjectTile = (tileIndex: number) => (data: EditorData) => {
    data.maps[0].layers.find((layer) => layer.type === 'object')!.tiles = [{ x: 2, y: 0, tilesetId: PROPS_ID, tileIndex }]
  }

  it('drops the other selections', async () => {
    const app = await renderPlacement({ tool: 'select' })
    await app.run((painter) => painter.setSelectedObjectTypeId('100'))
    await app.dispatch(setSelectedCell({ x: 0, y: 0 }), setSelectedEventId(500), setSelectedTileIndex(1))
    await app.click(3, 1)

    expect(app.state()).toMatchObject({ selectedObjectId: 'crate-1', selectedCell: null, selectedEventId: null, selectedTileIndex: null })
    expect(app.painter().selectedObjectTypeId).toBeNull()
  })

  it('keeps the selected object until a tile of the object layer is converted', async () => {
    const app = await renderPlacement({ tool: 'select', data: withObjectTile(TILE_WITHOUT_TYPE) })
    app.api.when(CREATE_TYPE, { delay: 500 })
    await app.dispatch(setSelectedObjectId('crate-1'))
    await app.click(2, 0)
    expect(app.state().selectedObjectId).toBe('crate-1')

    await app.wait(600)
    expect(app.state().selectedObjectId).toBe(app.draft().objects.at(-1)!.id)
    expect(app.draft().layers.find((layer) => layer.type === 'object')!.tiles).toEqual([])
    expect(app.painter().selectedObjectTypeId).toBeNull()
  })
})

describe('converting a tile of the object layer', () => {
  it('does not select the object after another tab was opened', async () => {
    const app = await renderPlacement({
      tool: 'select',
      data: (data) => {
        data.maps[0].layers.find((layer) => layer.type === 'object')!.tiles = [{ x: 2, y: 0, tilesetId: PROPS_ID, tileIndex: TILE_WITHOUT_TYPE }]
      },
    })
    app.api.when(CREATE_TYPE, { delay: 500 })
    await app.click(2, 0)
    await app.run((painter) => painter.handleSelectTab('background'))
    await app.wait(600)
    expect(app.objects()).toHaveLength(3)
    expect(app.state().selectedObjectId).toBeNull()
  })
})

describe('a new object type', () => {
  async function createdType(metadata: Record<string, unknown>) {
    const app = await renderPlacement({
      data: (data) => { data.tilesets.find((tileset) => tileset.id === PROPS_ID)!.tiles[TILE_WITHOUT_TYPE].metadata = metadata as TileMetadata },
    })
    await app.dispatch(setSelectedTileIndex(TILE_WITHOUT_TYPE))
    await app.click(1, 2)
    await app.wait(100)
    const [{ name, config }] = app.api.requests<ObjectTypeRequest>(CREATE_TYPE)
    return { name, solid: config.defaultSolid }
  }

  it.each([
    ['nothing', {}, { name: 'Object 2', solid: false }],
    ['the name of the group', { groupName: 'Barrel' }, { name: 'Barrel', solid: false }],
    ['a blank name', { groupName: '  ' }, { name: 'Object 2', solid: false }],
    ['"solid" first', { solid: false, defaultSolid: true, defaultCollision: 'solid' }, { name: 'Object 2', solid: false }],
    ['"defaultSolid" second', { defaultSolid: true, defaultCollision: 'none' }, { name: 'Object 2', solid: true }],
    ['"defaultCollision" last', { defaultCollision: 'solid' }, { name: 'Object 2', solid: true }],
  ])('uses %s from the tile', async (_name, metadata, expected) => {
    expect(await createdType(metadata)).toEqual(expected)
  })

  it('takes the collision of a composed tileset from the group', async () => {
    const slots = ['0,0', '1,0', '2,0']
    const app = await renderPlacement({
      data: (data) => {
        data.tilesets = data.tilesets.map((tileset) => (tileset.id === PROPS_ID
          ? makeComposedTileset(PROPS_ID, 'Props', slots, [makeTileGroup('walls', 'Walls', 'wall', 3, 1, slots)])
          : tileset))
      },
    })
    await app.dispatch(setSelectedTileIndex(TILE_WITHOUT_TYPE))
    await app.click(1, 2)
    await app.wait(100)
    expect(app.api.requests<ObjectTypeRequest>(CREATE_TYPE)).toEqual([expect.objectContaining({ name: 'Object 2', config: expect.objectContaining({ defaultSolid: true }) })])
  })
})

describe('events', () => {
  it('does not select a created event after another map was opened', async () => {
    const app = await renderPlacement({ tab: 'events' })
    app.api.when(CREATE_EVENT, { delay: 500 })
    await app.dispatch(setSelectedEventTypeForPlacement('checkpoint'))
    await app.click(1, 1)
    await app.dispatch(setActiveMapId(FOREST_ID))
    await app.wait(1000)

    expect(app.api.requests(CREATE_EVENT)).toHaveLength(1)
    expect(app.api.data.events).toHaveLength(2)
    expect(app.state().selectedEventId).toBeNull()
  })

  it('keeps the selected event when a new one cannot be created', async () => {
    const app = await renderPlacement({ tab: 'events' })
    app.api.when(CREATE_EVENT, { status: 500 })
    await app.dispatch(setSelectedEventTypeForPlacement('checkpoint'), setSelectedEventId(500))
    await app.click(1, 1)
    await app.wait(100)
    expect(app.state().selectedEventId).toBe(500)
  })

  it('erasing a cell deletes only its event and always drops the selection', async () => {
    const app = await renderPlacement({ tab: 'events', data: (data) => { data.events.push(makeEvent(501, 3, 3)) } })
    await app.dispatch(setSelectedEventId(501), setSelectedCell({ x: 0, y: 0 }))
    await app.run((painter) => painter.handleEraseCell(0, 0))
    expect(app.state()).toMatchObject({ selectedEventId: null, selectedCell: null })
    expect(app.api.calls).toEqual([])

    await app.run((painter) => painter.handleEraseCell(2, 2))
    await app.wait(1000)
    expect(app.api.calls.map((call) => `${call.method} ${call.path}`)).toEqual(['DELETE /api/events/500'])
  })

  it('deletes an event from outside the map and drops the selection', async () => {
    const app = await renderPlacement({ tab: 'events' })
    await app.dispatch(setSelectedEventId(500))
    const [event] = app.api.data.events
    await app.run((painter) => painter.handleDeleteEvent(event))
    await app.wait(100)
    expect(app.state().selectedEventId).toBeNull()
    expect(app.api.requests('DELETE /api/events/500')).toHaveLength(1)
  })
})

describe('spawn point', () => {
  it('is saved at once, together with the other changes of the draft', async () => {
    const app = await renderPlacement()
    await app.run((painter) => painter.setSelectedObjectTypeId('100'))
    await app.click(1, 1)
    await app.run((painter) => painter.handleSetTemporaryEntryPoint(3, 2))
    expect(app.state().temporaryEntryPoint).toEqual({ mapId: VILLAGE_ID, x: 3, y: 2 })
    expect(app.api.saves(VILLAGE_ID)).toEqual([expect.objectContaining({ spawnPoint: { x: 3, y: 2 }, objects: app.draft().objects })])
    expect(app.draft().objects).toHaveLength(3)

    await app.wait(1000)
    await app.run((painter) => painter.handleClearTemporaryEntryPoint())
    expect(app.state().temporaryEntryPoint).toBeNull()
    expect(app.api.saves(VILLAGE_ID).map((save) => save.spawnPoint)).toEqual([{ x: 3, y: 2 }, null])
    await app.wait(1000)
    expect(app.api.saves(VILLAGE_ID)).toHaveLength(2)
  })

  it('cannot be set or cleared without a map', async () => {
    const app = await renderPlacement({ mapId: null })
    const entryPoint = { mapId: VILLAGE_ID, x: 1, y: 1 }
    await app.dispatch(setTemporaryEntryPoint(entryPoint))
    await app.run((painter) => painter.handleSetTemporaryEntryPoint(3, 2))
    await app.run((painter) => painter.handleClearTemporaryEntryPoint())
    expect(app.state().temporaryEntryPoint).toBe(entryPoint)
    expect(app.api.calls).toEqual([])
  })
})

describe('changing an object', () => {
  it('replaces only the given fields and keeps the callback while the map is open', async () => {
    const app = await renderPlacement()
    const { handleUpdateObject } = app.painter()
    const [crate, table] = app.draft().objects
    await app.run(() => handleUpdateObject('crate-1', { x: 4 }))
    expect(app.draft().objects).toEqual([{ ...crate, x: 4 }, table])
    expect(app.painter().handleUpdateObject).toBe(handleUpdateObject)
  })

  it('is ignored after another map was opened', async () => {
    const app = await renderPlacement()
    const { handleUpdateObject } = app.painter()
    await app.dispatch(setActiveMapId(FOREST_ID), setActiveTilesetId(TERRAIN_ID))
    await app.wait(1000)
    const before = app.draft()
    await app.run(() => handleUpdateObject('crate-1', { x: 4 }))
    expect(app.draft()).toBe(before)
  })
})
