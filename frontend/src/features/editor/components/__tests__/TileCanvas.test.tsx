import { Provider } from 'react-redux'
import { store } from '../../../../app/store'
import { TileCanvas } from '../TileCanvas'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, onTestFinished, test, vi } from 'vitest'
import { stubCanvas } from '../../__tests__/harness/canvasStub'
import { makeEvent, makeMap, makeObjectType, makeTileset, PROPS_ID } from '../../__tests__/harness/fixtures'
import type { EnemyEditing } from '../../enemies'
import type { NpcEditing } from '../../npcs'
import { CenterEditor } from '../CenterEditor'
import { InspectorPanel } from '../InspectorPanel'
import { ObjectTypeThumbnail } from '../ObjectTypeThumbnail'

function setup() {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  onTestFinished(() => {
    act(() => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  })
  return { host, root, ...stubCanvas() }
}

const sheet = makeTileset(PROPS_ID, 'Terrain', 0, {
  columns: 4, rows: 3, tileWidth: 12, tileHeight: 16,
  tileMap: { '1,2': {} },
  groups: [{ id: 1, type: 'floor', name: 'Grass', tiles: ['1,2'] }],
})
const background = [{ x: 0, y: 0, tilesetId: PROPS_ID, tileIndex: 9 }]
const maps = [0, 1].map(gridCol => makeMap(gridCol + 1, 'Map' + gridCol,
  { gridCol, gridRow: 0, mapGroupId: 1 }, { background }))
const noop = () => {}
const enemies: EnemyEditing = {
  enemyTypes: [], listState: 'ready', looks: new Map(), obstacles: new Map(), chosenEnemyTypeId: null, selectedEnemy: null, projectSounds: {}, areEventsLoaded: true, onCreateAfterBattle: async () => {}, onOpenEvent: () => {},
  onChoose: noop, onUpdate: noop, onConfigure: noop, onRetryLoad: noop,
}
const npcs: NpcEditing = {
  listState: 'ready', looks: new Map(), chosenSpriteId: null, selectedNpc: null, areEventsLoaded: true, onCreateMessage: async () => null, onChoose: noop, onUpdate: noop, onImportSprite: noop, onRetryLoad: noop,
}
const props = {
  enemies,
  npcs,
  projectItems: { items: [], sprites: [] },
  tools: null,
  mapGroups: [], maps, mapListState: 'ready' as const, onRetryLoadMaps: noop, onCreateMap: noop,
  tilesetListState: 'ready' as const, paletteActions: { onRetryLoadTilesets: noop, onCreateTileset: noop, onImportTiles: noop }, activeMap: maps[0], mapLoadState: null, onRetryLoadMap: vi.fn(), activeTileset: sheet, activeTilesetId: sheet.id, tilesets: [sheet],
  activeTab: 'background' as const, drawMode: 'single' as const, showGrid: true, selectedTileIndex: 9,
  events: [], returnWarps: [], selectedReturnWarp: null, onSelectEvent: noop, objectTypes: [], selectedObject: null, selectedEvent: null, selectedObjectId: null,
  selectedObjectTypeId: null, selectedCell: null, selectedArea: null,
  selectedEventTypeForPlacement: null, spawnPoint: null, temporaryEntryPoint: null, gameStart: null, onUpdateGameStart: vi.fn(), isGameStartSelected: false, startPositions: null,
  onSelectTileset: noop, onSelectTab: noop, onSelectTile: noop, onSelectObjectType: noop,
  onSelectEventType: noop, onCellMouseDown: noop, onCellHover: noop, onMapLeave: noop,
  onCellMouseUp: noop, onCellContextMenu: noop, keyboard: { onUseCell: noop, onOpenCellMenu: noop }, onUpdateObject: noop, onEditObjectTile: noop,
  onUpdateEvent: async () => {}, gameFlow: { areMapsLoaded: false, playerBoxes: null, activeMap: null, onShow: noop }, phaseEditing: null, storyPhases: [], phaseId: null, onSelectPhase: noop, blockedEdit: null, onDeleteEvent: async () => {},
}

test('composed palette, tileset selector, map, neighbor, inspector and object draw the same sheet section', async () => {
  const { host, root, drawnOn } = setup()
  await act(() => root.render(<>
    <CenterEditor {...props} />
    <InspectorPanel {...props} />
    <ObjectTypeThumbnail tilesets={[sheet]} objectType={makeObjectType('1', 'Tree', 9)} />
  </>))
  const canvases = Array.from(host.querySelectorAll('canvas'))
  expect(canvases.map(canvas => canvas.width).sort()).toEqual([20, 32, 42, 44, 44, 72])
  for (const canvas of canvases) {
    expect(canvas.height).toBe(canvas.width)
    expect(drawnOn(canvas)).toEqual([{
      image: sheet.imageUrl, source: [12, 32, 12, 16], target: [0, 0, canvas.width, canvas.height],
    }])
  }
})

test('every view hides deleted pixels, and shows them again', async () => {
  const { host, root, drawnOn, transparentOn } = setup()
  const render = (tileset: typeof sheet) => act(() => root.render(<>
    <CenterEditor {...props} activeTileset={tileset} tilesets={[tileset]} />
    <InspectorPanel {...props} activeTileset={tileset} tilesets={[tileset]} />
    <ObjectTypeThumbnail tilesets={[tileset]} objectType={makeObjectType('1', 'Tree', 9)} />
  </>))
  await render({ ...sheet, tileMap: { '1,2': { deletedPixels: ['3,2'] } } })
  const canvases = Array.from(host.querySelectorAll('canvas'))
  expect(canvases).toHaveLength(6)
  for (const canvas of canvases) {
    expect(transparentOn(canvas)).toEqual(['3,2'])
    expect(drawnOn(canvas)).toEqual([{ image: sheet.imageUrl, source: [12, 32, 12, 16], target: [0, 0, canvas.width, canvas.height] }])
  }
  await render(sheet)
  expect(canvases.map(transparentOn)).toEqual([[], [], [], [], [], []])
})

test('regular palette uses the entire image', async () => {
  const { host, root, drawnOn } = setup()
  const regular = makeTileset(PROPS_ID, 'Grass', 1)
  await act(() => root.render(<CenterEditor {...props} activeMap={null} activeTileset={regular} tilesets={[regular]} />))
  expect(drawnOn(host.querySelector('canvas')!)).toEqual([{
    image: regular.tiles[0].imageUrl, source: [0, 0, 64, 64], target: [0, 0, 42, 42],
  }])
})

test('a late image cannot overwrite the current tile', async () => {
  const { host, root, hold, release, drawnOn } = setup()
  hold('/old.png')
  await act(() => root.render(<TileCanvas imageUrl="/old.png" size={42} label="Old" />))
  await act(() => root.render(<TileCanvas imageUrl="/new.png" size={42} label="New" />))
  const canvas = host.querySelector('canvas')!
  expect(canvas.getAttribute('aria-label')).toBe('New')
  release('/old.png')
  expect(drawnOn(canvas).map(call => call.image)).toEqual(['/new.png'])
})

test.each(['import', 'composed', 'no refs'])('%s grid keeps metadata width and empty positions', async mode => {
  const { host, root } = setup()
  const tileset = makeTileset(PROPS_ID, 'Grass', 2, {
    tileMap: mode === 'import' ? undefined : { '0,0': {} },
    groups: [{
      id: 1, type: 'floor', name: 'Grass', metadata: { width: 3 }, tiles: ['0,0', '1,0'],
      tileRefs: mode === 'no refs' ? undefined : [
        { tileId: PROPS_ID * 100, x: 1, y: 0 }, { tileId: PROPS_ID * 100 + 1, x: 0, y: 1 },
      ],
    }],
  })
  await act(() => root.render(<CenterEditor {...props} activeTileset={tileset} />))
  const grid = host.querySelector('canvas[aria-label="Tile 0"]')!.parentElement!
  expect(Array.from(grid.children, cell => cell.getAttribute('aria-label'))).toEqual(
    mode === 'no refs' ? ['Tile 0', 'Tile 1', null] : [null, 'Tile 0', null, 'Tile 1', null, null],
  )
})

test('import fallback offers tagged tiles then distinct typed tiles and dispatches the matching selection', async () => {
  const { host, root } = setup()
  const tileset = makeTileset(PROPS_ID, 'Mixed', 3)
  tileset.tiles[2].metadata.tileType = 'object'
  const objectTypes = [makeObjectType('a', 'Oak', 0), makeObjectType('b', 'Elm', 0)]
  const onSelectObjectType = vi.fn()
  const onSelectTile = vi.fn()
  await act(() => root.render(<CenterEditor {...props} activeTab="objects" activeTileset={tileset}
    tilesets={[{ ...tileset, type: 'object' }]} objectTypes={objectTypes}
    onSelectObjectType={onSelectObjectType} onSelectTile={onSelectTile} />))
  const tiles = Array.from(host.querySelectorAll('canvas[aria-label^="Tile "]'))
  expect(tiles.map(tile => tile.getAttribute('aria-label'))).toEqual(['Tile 2', 'Tile 0'])
  act(() => { tiles[1].dispatchEvent(new MouseEvent('click', { bubbles: true })) })
  expect(onSelectObjectType).toHaveBeenCalledWith('b')
  expect(onSelectTile).not.toHaveBeenCalled()
  act(() => { tiles[0].dispatchEvent(new MouseEvent('click', { bubbles: true })) })
  expect(onSelectObjectType).toHaveBeenLastCalledWith(null)
  expect(onSelectTile).toHaveBeenCalledWith(2)
})

test('TESS-438: the Events list describes a checkpoint as a respawn point', async () => {
  const { host, root } = setup()
  const checkpoint = makeEvent(1, 2, 3, { type: 'checkpoint', name: 'Camp' })
  await act(() => root.render(
    <Provider store={store}>
      <InspectorPanel {...props} maps={[]} activeTab="events" events={[checkpoint]} />
    </Provider>,
  ))
  expect(host.textContent).toContain('Sets the respawn point')
  expect(host.textContent).not.toContain('script: custom handler')
})
