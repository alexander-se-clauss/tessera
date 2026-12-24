import { describe, expect, it } from 'vitest'
import { makeEvent, makeMap, makeObject, makeObjectType, PROPS_ID, TERRAIN_ID } from '../../__tests__/harness/fixtures'
import { SOLID_CELL } from '../mapEdits'
import { brushTile, eraseAreaOnTab, eventsInArea } from '../mapTools'
import type { LayerType, SelectedArea } from '../types'

const AREA: SelectedArea = { start: { x: 2, y: 2 }, end: { x: 1, y: 1 } }

describe('brushTile', () => {
  it('needs a tileset and a tile on the Background tab', () => {
    expect(brushTile('background', TERRAIN_ID, 0)).toEqual({ tilesetId: TERRAIN_ID, tileIndex: 0 })
    expect(brushTile('background', TERRAIN_ID, null)).toBeNull()
    expect(brushTile('background', null, 0)).toBeNull()
  })

  it('always is a solid cell on the Collision tab', () => {
    expect(brushTile('collision', null, null)).toBe(SOLID_CELL)
    expect(brushTile('collision', TERRAIN_ID, 1)).toBe(SOLID_CELL)
  })
})

describe('eraseAreaOnTab', () => {
  const cell = { x: 1, y: 1, tilesetId: PROPS_ID, tileIndex: 0 }
  const map = makeMap(1, 'Map', { objects: [makeObject('inside', '100', 2, 2), makeObject('outside', '100', 3, 3)] }, { background: [cell], object: [cell], collision: [cell] })

  it.each([
    ['background', { background: 0, object: 1, collision: 1 }, ['inside', 'outside']],
    ['collision', { background: 1, object: 1, collision: 0 }, ['inside', 'outside']],
    ['objects', { background: 1, object: 0, collision: 1 }, ['outside']],
  ] as const)('erases only what the tab "%s" edits', (tab, tileCounts, objects) => {
    const next = eraseAreaOnTab(map, tab, [makeObjectType('100', 'Crate', 0)], AREA)
    const count = (type: LayerType) => next.layers.find((layer) => layer.type === type)!.tiles.length
    expect({ background: count('background'), object: count('object'), collision: count('collision') }).toEqual(tileCounts)
    expect(next.objects.map((object) => object.id)).toEqual(objects)
  })
})

it('eventsInArea includes the borders of a reversed area', () => {
  const events = [makeEvent(1, 1, 1), makeEvent(2, 2, 2), makeEvent(3, 0, 1), makeEvent(4, 2, 3)]
  expect(eventsInArea(events, AREA).map((event) => event.id)).toEqual([1, 2])
})
