// @vitest-environment happy-dom
import { act, createElement, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { FOREST_ID, HERO_ID, makeEditorData, makeEnemyType, PROPS_ID, TERRAIN_ID, VILLAGE_ID } from '../../__tests__/harness/fixtures'
import { createTestStore, tilesOf } from '../../__tests__/harness/renderEditor'
import { setActiveMapId, setActiveTilesetId, setSelectedObjectId, setSelectedTileIndex } from '../../model/editorSlice'
import type { DrawMode, EditorTab, GameMap, LayerType, PlacedEnemy, PlacedNpc } from '../../model/types'
import { useMapPainter } from '../useMapPainter'

const ENEMY_TYPES = [makeEnemyType('7', 'Slime'), makeEnemyType('8', 'Bat')]
const VILLAGE_TILES = ['0,0:10/0', '1,0:10/0']

/** The painter on the map "Village" with the tileset "Terrain", without the canvas and without requests. */
async function renderPainter({ tool = 'single', tab = 'background', tile = null, map: changeMap }: {
  tool?: DrawMode
  tab?: EditorTab
  tile?: number | null
  map?: (map: GameMap) => GameMap
} = {}) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const { maps, events, objectTypes, tilesets } = makeEditorData()
  const environmentTilesets = tilesets.filter((tileset) => tileset.assetType === 'environment')
  const sprites = tilesets.filter((tileset) => tileset.assetType === 'character')
  const store = createTestStore()
  store.dispatch(setActiveMapId(VILLAGE_ID))
  store.dispatch(setActiveTilesetId(TERRAIN_ID))
  const deleteEvent = vi.fn()
  const createEvent = vi.fn(async () => null)
  const flushDraft = vi.fn()

  let current: { draft: GameMap | null; painter: ReturnType<typeof useMapPainter> }
  function Probe() {
    const [draft, setDraft] = useState<GameMap | null>(() => changeMap?.(maps[0]) ?? maps[0])
    const painter = useMapPainter({
      draftMap: draft, onUpdateDraftMap: setDraft, onUpdateSharedMap: setDraft, storyPhases: [], phaseId: null, flushDraft, events, returnWarps: [], createEvent, placeGameStart: () => {}, gameStart: null, deleteEvent,
      serverObjectTypes: objectTypes, enemyTypes: ENEMY_TYPES, sprites, environmentTilesets, activeProjectId: 1,
    })
    // Hands the latest result to the test.
    current = { draft, painter }
    return null
  }

  const root = createRoot(document.createElement('div'))
  onTestFinished(async () => {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  })
  await act(async () => { root.render(createElement(Provider, { store, children: createElement(Probe) })) })

  const run = (action: (painter: ReturnType<typeof useMapPainter>) => void) => act(async () => action(current.painter))
  const dispatch = (action: Parameters<typeof store.dispatch>[0]) => act(async () => { store.dispatch(action) })
  await run((painter) => painter.setDrawMode(tool))
  await run((painter) => painter.handleSelectTab(tab))
  await dispatch(setSelectedTileIndex(tile))

  return {
    deleteEvent,
    flushDraft,
    run,
    dispatch,
    editorState: () => store.getState().editor,
    draft: () => current.draft!,
    painter: () => current.painter,
    tiles: (type: LayerType = 'background') => tilesOf(current.draft!, type),
    press: (x: number, y: number) => run((painter) => painter.handleAreaSelectionStart(x, y)),
    hover: (x: number, y: number) => run((painter) => painter.handleCellHover(x, y)),
    leave: () => run((painter) => painter.handleMapLeave()),
    /** The canvas reports the cell before the event reaches the window. */
    release: (x: number, y: number) => act(async () => {
      current.painter.handleAreaSelectionEnd(x, y)
      window.dispatchEvent(new MouseEvent('mouseup'))
    }),
    releaseOutside: () => act(async () => { window.dispatchEvent(new MouseEvent('mouseup')) }),
  }
}

describe('brush', () => {
  it('paints lines between the hovered cells until the button is released', async () => {
    const app = await renderPainter({ tile: 1 })
    await app.press(1, 1)
    await app.hover(3, 1)
    expect(app.tiles()).toEqual([...VILLAGE_TILES, '1,1:10/1', '2,1:10/1', '3,1:10/1'])
    expect(app.editorState().selectedCell).toEqual({ x: 3, y: 1 })
    expect(app.painter().selectedArea).toBeNull()
    expect(app.painter().isAreaDragging).toBe(false)

    await app.leave()
    await app.hover(3, 3)
    await app.release(3, 3)
    const painted = app.draft()
    expect(app.tiles()).toEqual([...VILLAGE_TILES, '1,1:10/1', '2,1:10/1', '3,1:10/1', '3,3:10/1'])

    await app.hover(0, 3)
    expect(app.draft()).toBe(painted)
  })

  it('starts the line at the first painted cell, not where a stroke without a tile began', async () => {
    const app = await renderPainter()
    const before = app.draft()
    await app.press(0, 1)
    await app.hover(1, 1)
    expect(app.draft()).toBe(before)

    await app.dispatch(setSelectedTileIndex(1))
    await app.hover(4, 1)
    expect(app.tiles()).toEqual([...VILLAGE_TILES, '4,1:10/1'])
  })

  it('TESS-448: ends the painting of a running stroke on the Collision tab', async () => {
    const app = await renderPainter({ tile: 1 })
    await app.press(1, 1)
    await app.run((painter) => painter.handleSelectTab('collision'))
    await app.hover(3, 1)

    expect(app.tiles()).toEqual([...VILLAGE_TILES, '1,1:10/1'])
    expect(app.tiles('collision')).toEqual(['4,3:null/0'])
  })

  it('does nothing while the mouse only hovers', async () => {
    const app = await renderPainter({ tile: 1 })
    const before = app.draft()
    await app.hover(2, 2)
    await app.release(2, 2)

    expect(app.draft()).toBe(before)
    expect(app.editorState().selectedCell).toBeNull()
  })
})

it('the select tool selects only the pressed cell', async () => {
  const app = await renderPainter({ tool: 'select', tile: 1 })
  const before = app.draft()
  await app.press(1, 1)
  await app.hover(3, 3)
  await app.release(3, 3)

  expect(app.draft()).toBe(before)
  expect(app.editorState().selectedCell).toEqual({ x: 1, y: 1 })
  expect(app.painter().selectedArea).toBeNull()
})

describe('dragging an area', () => {
  it('erases only when the button is released, up to the cell of the release', async () => {
    const app = await renderPainter({ tool: 'erase' })
    const before = app.draft()
    await app.press(2, 1)
    await app.hover(1, 1)
    expect(app.painter().selectedArea).toEqual({ start: { x: 2, y: 1 }, end: { x: 1, y: 1 } })
    expect(app.painter().isAreaDragging).toBe(true)
    expect(app.editorState().selectedCell).toEqual({ x: 2, y: 1 })
    expect(app.draft()).toBe(before)

    await app.release(1, 0)
    expect(app.tiles()).toEqual(['0,0:10/0'])
    expect(app.tiles('collision')).toEqual(['4,3:null/0'])
    expect(app.painter().selectedArea).toBeNull()
    expect(app.painter().isAreaDragging).toBe(false)
  })

  it('keeps the last cell when the mouse leaves the map and the button is released outside', async () => {
    const app = await renderPainter({ tool: 'erase' })
    await app.press(1, 1)
    await app.hover(0, 0)
    await app.leave()
    expect(app.painter().selectedArea).toEqual({ start: { x: 1, y: 1 }, end: { x: 0, y: 0 } })

    await app.releaseOutside()
    expect(app.tiles()).toEqual([])
    expect(app.painter().selectedArea).toBeNull()
  })

  it.each(['background', 'objects', 'events'] as const)('keeps the rectangle after the release on the tab "%s"', async (tab) => {
    const app = await renderPainter({ tool: 'area', tab })
    const before = app.draft()
    await app.press(3, 2)
    await app.release(2, 1)
    await app.hover(0, 0)

    expect(app.painter().selectedArea).toEqual({ start: { x: 3, y: 2 }, end: { x: 2, y: 1 } })
    expect(app.painter().isAreaDragging).toBe(false)
    expect(app.draft()).toBe(before)
    expect(app.editorState().selectedCell).toEqual(tab === 'background' ? { x: 3, y: 2 } : null)
  })

  it('deletes the events of the area without touching the map', async () => {
    const app = await renderPainter({ tool: 'erase', tab: 'events' })
    const before = app.draft()
    await app.press(3, 3)
    await app.release(2, 2)

    expect(app.deleteEvent.mock.calls.map(([event]) => event.id)).toEqual([500])
    expect(app.draft()).toBe(before)
  })

  it('turns text selection off until the button is released', async () => {
    document.body.style.userSelect = 'text'
    const app = await renderPainter({ tool: 'erase' })
    await app.press(2, 1)
    expect(document.body.style.userSelect).toBe('none')
    await app.releaseOutside()
    expect(document.body.style.userSelect).toBe('text')
    document.body.style.userSelect = ''
  })

  it.each(['erase', 'area'] as const)('is cancelled when the tab changes (%s)', async (tool) => {
    const app = await renderPainter({ tool })
    const before = app.draft()
    await app.press(0, 0)
    await app.hover(4, 3)
    await app.run((painter) => painter.handleSelectTab('collision'))
    expect(app.painter().selectedArea).toBeNull()
    expect(app.painter().isAreaDragging).toBe(false)

    await app.hover(2, 2)
    await app.release(2, 2)
    expect(app.painter().selectedArea).toBeNull()
    expect(app.draft()).toBe(before)
  })
})

describe('TESS-448: Collision tab', () => {
  it.each(['select', 'single', 'erase', 'area'] as const)('only selects the pressed cell with the tool "%s", which is kept for the other tabs', async (tool) => {
    const app = await renderPainter({ tool, tab: 'collision' })
    const before = app.draft()
    expect(app.painter().drawMode).toBe('select')
    await app.press(4, 3)
    await app.hover(1, 1)
    await app.release(1, 1)
    await app.run((painter) => painter.handleEraseCell(4, 3))

    expect(app.draft()).toBe(before)
    expect(app.painter().selectedArea).toBeNull()
    expect(app.editorState().selectedCell).toEqual({ x: 4, y: 3 })
    await app.run((painter) => painter.handleSelectTab('background'))
    expect(app.painter().drawMode).toBe(tool)
  })
})

describe('selected rectangle', () => {
  async function renderSelection(map?: (map: GameMap) => GameMap) {
    const app = await renderPainter({ tool: 'area', map })
    await app.press(1, 1)
    await app.release(0, 0)
    return app
  }

  it('is filled once, with the tile of the active tileset', async () => {
    const app = await renderSelection()
    await app.run((painter) => painter.handlePaintSelectedArea(2))
    expect(app.tiles()).toEqual(['0,0:10/2', '0,1:10/2', '1,0:10/2', '1,1:10/2'])
    expect(app.painter().selectedArea).toBeNull()

    const painted = app.draft()
    await app.run((painter) => painter.handlePaintSelectedArea(1))
    expect(app.draft()).toBe(painted)
  })

  it('stays after filling when the map has no such layer', async () => {
    const app = await renderSelection((map) => ({ ...map, layers: [] }))
    const before = app.draft()
    await app.run((painter) => painter.handlePaintSelectedArea(1))
    expect(app.painter().selectedArea).not.toBeNull()
    expect(app.draft()).toBe(before)
  })

  it.each([
    ['the tool', (app: Awaited<ReturnType<typeof renderPainter>>) => app.run((painter) => painter.setDrawMode('single'))],
    ['the tab', (app) => app.run((painter) => painter.handleSelectTab('collision'))],
    ['the tileset', (app) => app.dispatch(setActiveTilesetId(PROPS_ID))],
    ['the map', (app) => app.dispatch(setActiveMapId(FOREST_ID))],
  ] as Array<[string, (app: Awaited<ReturnType<typeof renderPainter>>) => Promise<void>]>)('is dropped when %s changes', async (_name, change) => {
    const app = await renderSelection()
    expect(app.painter().selectedArea).not.toBeNull()
    await change(app)
    expect(app.painter().selectedArea).toBeNull()
  })
})

describe('erasing one cell', () => {
  it('keeps the draft when the cell is empty, so the map is not saved', async () => {
    const app = await renderPainter()
    const before = app.draft()
    await app.run((painter) => painter.handleEraseCell(3, 3))

    expect(app.draft()).toBe(before)
    expect(app.draft()).toEqual(before)
    expect(app.editorState().selectedCell).toEqual({ x: 3, y: 3 })
    expect(app.flushDraft).not.toHaveBeenCalled()
  })

  it('erases the object, and the tile of the object layer only without an object', async () => {
    const app = await renderPainter({
      tab: 'objects',
      map: (map) => ({
        ...map,
        layers: map.layers.map((layer) => (layer.type === 'object' ? { ...layer, tiles: [{ x: 1, y: 3, tilesetId: PROPS_ID, tileIndex: 0 }] } : layer)),
      }),
    })
    await app.dispatch(setSelectedObjectId('crate-1'))
    await app.run((painter) => painter.handleEraseCell(1, 3))
    expect(app.draft().objects.map((object) => object.id)).toEqual(['crate-1'])
    expect(app.tiles('object')).toEqual(['1,3:20/0'])
    expect(app.editorState().selectedObjectId).toBeNull()

    await app.dispatch(setSelectedObjectId('crate-1'))
    await app.run((painter) => painter.handleEraseCell(1, 3))
    expect(app.tiles('object')).toEqual([])
    expect(app.editorState().selectedObjectId).toBe('crate-1')
  })

  it('keeps the draft when a right click on the Objects tab hits no object', async () => {
    const app = await renderPainter({ tab: 'objects' })
    const before = app.draft()
    await app.run((painter) => painter.handleCellContextMenu(0, 0, 2, 2))
    expect(app.draft()).toBe(before)
    expect(app.painter().contextMenu).toBeNull()

    await app.run((painter) => painter.handleCellContextMenu(0, 0, 3, 1))
    expect(app.draft().objects.map((object) => object.id)).toEqual(['table-1'])
  })
})

describe('TESS-409: enemies', () => {
  const placed: PlacedEnemy[] = [
    { id: 'a', enemyTypeId: '7', x: 1, y: 1, facing: 'left', returns: 'on_room_exit' },
    { id: 'b', enemyTypeId: '8', x: 3, y: 1, facing: 'down', returns: 'on_room_exit' },
  ]
  const withEnemies = (map: GameMap) => ({ ...map, enemies: placed })
  const positions = ({ enemies }: GameMap) => enemies.map(({ id, x, y }) => `${id}:${x},${y}`)

  it('places the chosen type and selects the new enemy', async () => {
    const app = await renderPainter({ tab: 'enemies' })
    await app.run((painter) => painter.setChosenEnemyTypeId('8'))
    await app.press(2, 1)
    await app.release(2, 1)
    const [enemy] = app.draft().enemies
    expect(app.draft().enemies).toEqual([{ id: expect.any(String), enemyTypeId: '8', x: 2, y: 1, facing: 'down', returns: 'on_room_exit' }])
    expect(app.editorState().selectedEnemyId).toBe(enemy.id)
  })

  it('selects with the brush while no type is chosen', async () => {
    const app = await renderPainter({ tab: 'enemies', map: withEnemies })
    const before = app.draft()
    await app.press(1, 1)
    await app.hover(2, 1)
    await app.release(2, 1)
    expect(app.draft()).toBe(before)
  })

  it('drags the selected enemy, past another one, until the button is released', async () => {
    const app = await renderPainter({ tool: 'select', tab: 'enemies', map: withEnemies })
    await app.press(1, 1)
    expect(app.editorState().selectedEnemyId).toBe('a')
    await app.hover(2, 1)
    await app.hover(3, 1)
    expect(positions(app.draft())).toEqual(['a:2,1', 'b:3,1'])
    await app.hover(4, 1)
    await app.release(4, 1)
    await app.hover(4, 2)
    expect(positions(app.draft())).toEqual(['a:4,1', 'b:3,1'])
    expect(app.draft().enemies[0]).toEqual({ ...placed[0], x: 4 })
  })

  it('drags an object by the cell that was pressed', async () => {
    const app = await renderPainter({ tab: 'objects', tool: 'select' })
    await app.press(1, 3)
    await app.hover(3, 2)
    await app.release(3, 2)
    expect(app.draft().objects.map(({ id, x, y }) => `${id}:${x},${y}`)).toEqual(['crate-1:3,1', 'table-1:2,2'])
  })

  it('does not drag anything from an empty cell or on another tab', async () => {
    const app = await renderPainter({ tool: 'select', tab: 'enemies', map: withEnemies })
    const before = app.draft()
    await app.press(1, 1)
    await app.release(1, 1)
    await app.press(0, 0)
    expect(app.editorState().selectedEnemyId).toBeNull()
    await app.hover(0, 1)
    await app.release(0, 1)
    await app.run((painter) => painter.handleSelectTab('objects'))
    await app.press(1, 1)
    await app.hover(2, 2)
    await app.release(2, 2)
    expect(app.draft()).toBe(before)
  })

  it('deletes with the eraser and with a right-click, and only enemies', async () => {
    const app = await renderPainter({ tool: 'erase', tab: 'enemies', map: withEnemies })
    const { layers, objects } = app.draft()
    await app.press(0, 0)
    await app.hover(2, 2)
    await app.release(2, 2)
    expect(positions(app.draft())).toEqual(['b:3,1'])
    await app.run((painter) => painter.handleCellContextMenu(0, 0, 3, 1))
    expect(app.draft().enemies).toEqual([])
    expect(app.painter().contextMenu).toBeNull()
    expect(app.draft()).toMatchObject({ layers, objects })
  })

  it('leaves enemies alone when objects are erased', async () => {
    const app = await renderPainter({ tool: 'erase', tab: 'objects', map: withEnemies })
    await app.press(0, 0)
    await app.hover(4, 3)
    await app.release(4, 3)
    expect(app.draft().objects).toEqual([])
    expect(app.draft().enemies).toEqual(placed)
  })

  it('forgets the selection and the chosen type on another tab', async () => {
    const app = await renderPainter({ tab: 'enemies', map: withEnemies })
    await app.press(1, 1)
    await app.release(1, 1)
    expect(app.editorState().selectedEnemyId).toBe('a')
    await app.run((painter) => painter.setChosenEnemyTypeId('7'))
    await app.run((painter) => painter.handleSelectTab('background'))
    expect(app.editorState().selectedEnemyId).toBeNull()
    expect(app.painter().chosenEnemyTypeId).toBeNull()
  })
})

describe('TESS-451: NPCs', () => {
  const placed: PlacedNpc[] = [
    { id: 'a', spriteId: HERO_ID, x: 1, y: 1, facing: 'left' },
    { id: 'b', spriteId: HERO_ID, x: 3, y: 1, facing: 'down' },
  ]
  const enemy: PlacedEnemy = { id: 'enemy', enemyTypeId: '7', x: 1, y: 1, facing: 'down', returns: 'on_room_exit' }
  const withNpcs = (map: GameMap) => ({ ...map, npcs: placed, enemies: [enemy] })
  const positions = ({ npcs }: GameMap) => npcs.map(({ id, x, y }) => `${id}:${x},${y}`)

  it('places the chosen sprite and selects the new NPC', async () => {
    const app = await renderPainter({ tab: 'npcs' })
    await app.run((painter) => painter.setChosenNpcSpriteId(HERO_ID))
    await app.press(2, 1)
    await app.release(2, 1)
    expect(app.draft().npcs).toEqual([{ id: expect.any(String), spriteId: HERO_ID, x: 2, y: 1, facing: 'down' }])
    expect(app.editorState().selectedNpcId).toBe(app.draft().npcs[0].id)
  })

  it('places nothing for a sprite that does not exist anymore', async () => {
    const app = await renderPainter({ tab: 'npcs', map: withNpcs })
    const before = app.draft()
    await app.run((painter) => painter.setChosenNpcSpriteId(999))
    await app.press(1, 1)
    await app.release(1, 1)
    expect(app.draft()).toBe(before)
    expect(app.editorState().selectedNpcId).toBe('a')
  })

  it('drags the selected NPC past another one, and leaves the enemy in the same cell', async () => {
    const app = await renderPainter({ tool: 'select', tab: 'npcs', map: withNpcs })
    await app.press(1, 1)
    await app.hover(3, 1)
    expect(positions(app.draft())).toEqual(['a:1,1', 'b:3,1'])
    await app.hover(4, 1)
    await app.release(4, 1)
    await app.hover(4, 2)
    expect(positions(app.draft())).toEqual(['a:4,1', 'b:3,1'])
    expect(app.draft().enemies).toEqual([enemy])
  })

  it('deletes with the eraser and with a right-click, and only NPCs', async () => {
    const app = await renderPainter({ tool: 'erase', tab: 'npcs', map: withNpcs })
    const { layers, objects, enemies } = app.draft()
    await app.press(0, 0)
    await app.hover(2, 2)
    await app.release(2, 2)
    expect(positions(app.draft())).toEqual(['b:3,1'])
    await app.run((painter) => painter.handleCellContextMenu(0, 0, 3, 1))
    expect(app.draft().npcs).toEqual([])
    expect(app.painter().contextMenu).toBeNull()
    expect(app.draft()).toMatchObject({ layers, objects, enemies })
  })

  it('is left alone by the enemy tools', async () => {
    const app = await renderPainter({ tool: 'erase', tab: 'enemies', map: withNpcs })
    await app.press(0, 0)
    await app.hover(4, 3)
    await app.release(4, 3)
    expect(app.draft().enemies).toEqual([])
    expect(app.draft().npcs).toEqual(placed)
  })

  it('forgets the choice and the selection on another tab', async () => {
    const app = await renderPainter({ tab: 'npcs', map: withNpcs })
    await app.press(1, 1)
    await app.release(1, 1)
    await app.run((painter) => painter.setChosenNpcSpriteId(HERO_ID))
    await app.run((painter) => painter.handleSelectTab('enemies'))
    expect(app.editorState().selectedNpcId).toBeNull()
    expect(app.painter().chosenNpcSpriteId).toBeNull()
  })
})
