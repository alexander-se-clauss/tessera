import { TileCanvas } from '../TileCanvas'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, onTestFinished, test, vi } from 'vitest'
import { stubCanvas } from '../../__tests__/harness/canvasStub'
import { makeMap, makeObjectType, makeTileset, PROPS_ID } from '../../__tests__/harness/fixtures'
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
const props = {
  maps, activeMap: maps[0], activeTileset: sheet, activeTilesetId: sheet.id, tilesets: [sheet],
  activeTab: 'background' as const, drawMode: 'single' as const, showGrid: true, selectedTileIndex: 9,
  events: [], objectTypes: [], selectedObject: null, selectedEvent: null, selectedObjectId: null,
  selectedObjectTypeId: null, selectedCell: null, selectedArea: null, hoveredCell: null,
  selectedEventTypeForPlacement: null, spawnPoint: null, temporaryEntryPoint: null,
  onSelectTileset: noop, onSelectTab: noop, onSelectTile: noop, onSelectObjectType: noop,
  onSelectEventType: noop, onCellClick: noop, onCellMouseDown: noop, onCellHover: noop,
  onCellMouseUp: noop, onCellContextMenu: noop, onUpdateObject: noop,
  onUpdateEvent: async () => {}, onDeleteEvent: async () => {},
}

test('composed palette, map, neighbor, inspector and object draw the same sheet section', async () => {
  const { host, root, drawnOn } = setup()
  await act(() => root.render(<>
    <CenterEditor {...props} />
    <InspectorPanel {...props} />
    <ObjectTypeThumbnail tilesets={[sheet]} objectType={makeObjectType('1', 'Tree', 9)} />
  </>))
  const canvases = Array.from(host.querySelectorAll('canvas'))
  expect(canvases.map(canvas => canvas.width).sort()).toEqual([32, 42, 44, 44, 72])
  for (const canvas of canvases) {
    expect(canvas.height).toBe(canvas.width)
    expect(drawnOn(canvas)).toEqual([{
      image: sheet.imageUrl, source: [12, 32, 12, 16], target: [0, 0, canvas.width, canvas.height],
    }])
  }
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
