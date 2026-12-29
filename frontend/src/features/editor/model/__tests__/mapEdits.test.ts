import { describe, expect, it, test } from 'vitest'
import { makeMap, makeObject, makeObjectType, makeTileset, PROPS_ID, TERRAIN_ID } from '../../__tests__/harness/fixtures'
import type { GameMap, LayerType, SelectedArea } from '../types'
import {
  cellArea,
  convertTileToObject,
  defaultEventProperties,
  eraseObjectAt,
  eraseObjectsInArea,
  eraseTiles,
  makeMapObject,
  moveObject,
  paintTileLine,
  paintTiles,
  placeObject,
} from '../mapEdits'
import { composedTileDefaultSolid } from '../tileCollision'

const CRATE = makeObjectType('100', 'Crate', 0)
const TABLE = makeObjectType('101', 'Table', 1, 2)
const OBJECT_TYPES = [CRATE, TABLE]
const TILE = { tilesetId: TERRAIN_ID, tileIndex: 1 }

const area = (startX: number, startY: number, endX: number, endY: number): SelectedArea => ({ start: { x: startX, y: startY }, end: { x: endX, y: endY } })
const tile = (x: number, y: number, tileIndex = 0) => ({ x, y, tilesetId: TERRAIN_ID, tileIndex })
const tiles = (map: GameMap, type: LayerType) => map.layers.find((layer) => layer.type === type)!.tiles
const cells = (map: GameMap, type: LayerType = 'background') => tiles(map, type).map(({ x, y }) => `${x},${y}`)
const objectIds = (map: GameMap) => map.objects.map((object) => object.id)

/** 5x4 cells, "crate" at (3,1), "table" covering (0,3) and (1,3). */
const mapWithObjects = () => makeMap(1, 'Map', { objects: [makeObject('crate', '100', 3, 1), makeObject('table', '101', 0, 3)] })

describe('moveObject', () => {
  it('moves only the object, with its properties', () => {
    const map = mapWithObjects()
    expect(moveObject(map, OBJECT_TYPES, 'table', { x: 3, y: 2 }).objects).toEqual([map.objects[0], { ...map.objects[1], x: 3, y: 2 }])
  })

  it.each([
    ['leaves the map with a part', { x: 4, y: 2 }],
    ['starts where another object starts', { x: 3, y: 1 }],
    ['stays in its cell', { x: 0, y: 3 }],
    ['goes above the map', { x: 0, y: -1 }],
  ])('returns the same map if the object %s', (_name, cell) => {
    const map = mapWithObjects()
    expect(moveObject(map, OBJECT_TYPES, 'table', cell)).toBe(map)
  })
})

describe('paintTileLine', () => {
  it.each([
    ['a single cell', [2, 1], [2, 1], ['2,1']],
    ['a row, backwards', [3, 0], [1, 0], ['3,0', '2,0', '1,0']],
    ['a column', [1, 0], [1, 2], ['1,0', '1,1', '1,2']],
    ['a flat slope', [0, 0], [4, 2], ['0,0', '1,1', '2,1', '3,2', '4,2']],
  ] as const)('paints %s', (_name, [fromX, fromY], [toX, toY], expected) => {
    const next = paintTileLine(makeMap(1, 'Map'), 'background', { x: fromX, y: fromY }, { x: toX, y: toY }, TILE)
    expect(cells(next)).toEqual(expected)
  })
})

describe('paintTiles', () => {
  it('replaces the tile of one cell and leaves the input and the other layers alone', () => {
    const map = makeMap(1, 'Map', {}, { background: [tile(0, 0), tile(1, 0)], collision: [tile(0, 0)] })
    const before = structuredClone(map)
    const next = paintTiles(map, 'background', cellArea(0, 0), TILE)

    expect(tiles(next, 'background')).toEqual([tile(1, 0), tile(0, 0, 1)])
    expect(tiles(next, 'collision')).toBe(tiles(map, 'collision'))
    expect(map).toEqual(before)
  })

  it('fills a reversed area row by row, including its borders', () => {
    const next = paintTiles(makeMap(1, 'Map'), 'background', area(2, 2, 1, 1), TILE)
    expect(cells(next)).toEqual(['1,1', '2,1', '1,2', '2,2'])
  })

  it('fills the whole map from corner to corner', () => {
    const painted = cells(paintTiles(makeMap(1, 'Map'), 'background', area(0, 0, 4, 3), TILE))
    expect(painted).toHaveLength(20)
    expect(painted).toEqual(expect.arrayContaining(['0,0', '4,0', '0,3', '4,3']))
  })

  it('does not clip the area to the map', () => {
    expect(cells(paintTiles(makeMap(1, 'Map'), 'background', area(4, 3, 5, 3), TILE))).toEqual(['4,3', '5,3'])
  })

  it('returns the same map when the layer is missing', () => {
    const map = makeMap(1, 'Map', { layers: [] })
    expect(paintTiles(map, 'background', cellArea(0, 0), TILE)).toBe(map)
  })
})

describe('eraseTiles', () => {
  it('erases a reversed area on one layer only', () => {
    const background = [tile(0, 0), tile(4, 3), tile(1, 1), tile(3, 3)]
    const map = makeMap(1, 'Map', {}, { background, collision: background })
    const next = eraseTiles(map, 'background', area(4, 3, 1, 1))

    expect(cells(next)).toEqual(['0,0'])
    expect(cells(next, 'collision')).toHaveLength(4)
    expect(cells(map)).toHaveLength(4)
  })

  it('returns the same map when all cells are empty', () => {
    const map = makeMap(1, 'Map', {}, { background: [tile(0, 0)] })
    expect(eraseTiles(map, 'background', area(1, 0, 4, 3))).toBe(map)
    expect(eraseTiles(map, 'collision', area(0, 0, 4, 3))).toBe(map)
  })

  it('returns the same map when the layer is missing', () => {
    const map = makeMap(1, 'Map', { layers: [] })
    expect(eraseTiles(map, 'background', cellArea(0, 0))).toBe(map)
  })
})

describe('eraseObjectsInArea', () => {
  it.each([
    ['only the second cell of a wide object', area(1, 3, 1, 3), ['crate']],
    ['the cell next to a wide object', area(2, 3, 2, 3), ['crate', 'table']],
    ['a reversed area over all objects', area(3, 3, 1, 1), []],
    ['an area above the objects', area(0, 0, 4, 0), ['crate', 'table']],
  ])('handles %s', (_, erased, remaining) => {
    expect(objectIds(eraseObjectsInArea(mapWithObjects(), OBJECT_TYPES, erased))).toEqual(remaining)
  })

  it('treats an object without a known type as one cell', () => {
    expect(objectIds(eraseObjectsInArea(mapWithObjects(), [], area(1, 3, 1, 3)))).toEqual(['crate', 'table'])
    expect(objectIds(eraseObjectsInArea(mapWithObjects(), [], area(0, 3, 0, 3)))).toEqual(['crate'])
  })
})

it('eraseObjectsInArea returns the same map when there is no object', () => {
  const map = mapWithObjects()
  expect(eraseObjectsInArea(map, OBJECT_TYPES, area(9, 9, 9, 9))).toBe(map)
})

describe('eraseObjectAt', () => {
  it('erases a wide object by its second cell', () => {
    expect(objectIds(eraseObjectAt(mapWithObjects(), OBJECT_TYPES, 1, 3))).toEqual(['crate'])
  })

  it('erases only the topmost of two objects in the same cell', () => {
    const map = makeMap(1, 'Map', { objects: [makeObject('lower', '100', 1, 1), makeObject('upper', '100', 1, 1)] })
    expect(objectIds(eraseObjectAt(map, OBJECT_TYPES, 1, 1))).toEqual(['lower'])
  })

  it('returns the same map when the cell is free', () => {
    const map = mapWithObjects()
    expect(eraseObjectAt(map, OBJECT_TYPES, 2, 3)).toBe(map)
  })
})

describe('placeObject', () => {
  it('replaces all objects that start in the cell', () => {
    const map = makeMap(1, 'Map', { objects: [makeObject('a', '100', 1, 1), makeObject('b', '100', 1, 1), makeObject('c', '100', 2, 1)] })
    expect(objectIds(placeObject(map, makeObject('new', '100', 1, 1)))).toEqual(['c', 'new'])
    expect(objectIds(map)).toEqual(['a', 'b', 'c'])
  })

  it('keeps a wide object that only covers the cell', () => {
    expect(objectIds(placeObject(mapWithObjects(), makeObject('new', '100', 1, 3)))).toEqual(['crate', 'table', 'new'])
  })
})

describe('convertTileToObject', () => {
  it('replaces the tile of the object layer with the object', () => {
    const map = makeMap(1, 'Map', {}, { object: [tile(2, 0), tile(3, 0)], background: [tile(2, 0)] })
    const next = convertTileToObject(map, makeObject('new', '100', 2, 0))

    expect(cells(next, 'object')).toEqual(['3,0'])
    expect(cells(next)).toEqual(['2,0'])
    expect(objectIds(next)).toEqual(['new'])
  })

  it('places the object when the map has no object layer', () => {
    expect(objectIds(convertTileToObject(makeMap(1, 'Map', { layers: [] }), makeObject('new', '100', 2, 0)))).toEqual(['new'])
  })
})

describe('makeMapObject', () => {
  it('starts in the default state of its type', () => {
    const lamp = { ...CRATE, config: { ...CRATE.config, defaultState: 'lit' } }
    const properties = { objectTypeId: '100', currentState: null, movement: null, interaction: null, solidOverride: null }
    expect(makeMapObject('new', CRATE, 1, 2)).toEqual({ id: 'new', objectTypeId: '100', x: 1, y: 2, properties })
    expect(makeMapObject('new', lamp, 1, 2).properties).toEqual({ ...properties, currentState: 'lit' })
  })
})

test('defaultEventProperties depend on the event type', () => {
  expect(defaultEventProperties('trigger')).toEqual({ interaction: { type: 'trigger', triggerId: '' } })
  expect(defaultEventProperties('message')).toEqual({ text: '' })
  expect(defaultEventProperties('checkpoint')).toEqual({ activation: 'on_enter' })
})

describe('composedTileDefaultSolid', () => {
  const composed = (group: object, type: 'background' | 'object' = 'background') => makeTileset(PROPS_ID, 'Composed', 0, {
    type,
    columns: 3,
    tileMap: { '1,1': {} },
    groups: [{ id: 1, name: 'Group', type: 'floor', tiles: ['1,1'], tileRefs: [{ tileId: 7, x: 0, y: 0 }], ...group }],
  })

  it('is false without a tileset, a tile map or a matching group', () => {
    expect(composedTileDefaultSolid(undefined, 4)).toBe(false)
    expect(composedTileDefaultSolid(makeTileset(PROPS_ID, 'Plain', 5, { type: 'object' }), 4)).toBe(false)
    expect(composedTileDefaultSolid(composed({ type: 'wall' }), 3)).toBe(false)
  })

  it.each([
    ['a floor group', composed({}), false],
    ['a wall group', composed({ type: 'wall' }), true],
    ['an object tileset', composed({}, 'object'), true],
    ['a solid default collision', composed({ metadata: { defaultCollision: 'solid' } }), true],
    ['group metadata over the type', composed({ type: 'wall', metadata: { solid: false } }), false],
    ['the group flag over its metadata', composed({ solid: true, metadata: { solid: false } }), true],
    ['the tile override over the group flag', composed({ solid: true, metadata: { tileOverrides: { 7: { solid: false } } } }), false],
  ])('uses %s', (_, tileset, solid) => {
    expect(composedTileDefaultSolid(tileset, 4)).toBe(solid)
  })
})
