import { describe, expect, it } from 'vitest'
import { makeObject, makeObjectType, makeTileset, PROPS_ID } from '../../../__tests__/harness/fixtures'
import type { LayerType, MapObject, ObjectType, TileCell } from '../../../model/types'
import { createEngine, groupMap } from './harness/createEngine'

const VIEWPORT = { width: 10, height: 8 }
const IMAGES = { '1:0': 'grass', '1:1': 'leaves', '1:2': 'object layer', '20:0': 'crate' }
const cell = (x: number, y: number, tileIndex: number): TileCell => ({ x, y, tilesetId: 1, tileIndex })

describe('drawing order', () => {
  /** Grass, a crate, the player and leaves are in the same cell. The player walks from map 1 to map 2 in the east. */
  function setup() {
    const scene = (x: number) => ({
      objects: [makeObject(`crate-${x}`, 'crate', x, 0)],
      tiles: { background: [cell(x, 0, 0)], object: [cell(x, 0, 2)], foreground: [cell(x, 0, 1)] } satisfies Partial<Record<LayerType, TileCell[]>>,
    })
    const from = scene(9)
    const to = scene(0)
    const maps = [
      groupMap(1, 0, 0, { ...VIEWPORT, objects: from.objects }, from.tiles),
      groupMap(2, 1, 0, { ...VIEWPORT, objects: to.objects }, to.tiles),
    ]
    return createEngine({ map: maps[0], maps, spawn: { x: 9, y: 0 }, objectTypes: [makeObjectType('crate', 'crate', 0)], images: IMAGES })
  }

  it('keeps the foreground above objects and the player before, during and after the slide', async () => {
    const { drawn, press, advance, settle, mapId } = setup()
    const names = () => drawn().map(({ name }) => name)
    expect(names()).toEqual(['grass', 'crate', 'player', 'leaves'])

    press('d')
    advance(0.02)
    await settle()
    for (let time = 0; time < 0.3; time += 0.06) {
      expect(names()).toEqual(['grass', 'crate', 'grass', 'crate', 'player', 'leaves', 'leaves'])
      advance(0.06)
    }
    advance(0.02)
    expect(mapId()).toBe(2)
    expect(names()).toEqual(['grass', 'crate', 'player', 'leaves'])
  })
})

describe('object sprites', () => {
  const base = makeObjectType('switch', 'switch', 1)
  const switchType: ObjectType = {
    ...base,
    config: {
      ...base.config,
      isStateful: true,
      stateDefs: [
        { id: 'a', name: 'A', sprite: { tileIndex: 1 }, collision: 'passable' },
        { id: 'b', name: 'B', sprite: { tileIndex: 2 }, collision: 'passable' },
      ],
    },
  }

  /** Walks from map 1 with the object to map 2 in the east. Returns the names of the drawn objects. */
  async function cross(properties: Partial<MapObject['properties']>, change?: (object: MapObject) => void, tileMap?: Record<string, object>) {
    const object = makeObject('a', 'switch', 9, 0)
    object.properties = { ...object.properties, ...properties }
    const maps = [groupMap(1, 0, 0, { ...VIEWPORT, objects: [object] }), groupMap(2, 1, 0, VIEWPORT)]
    const isDoor = properties.interaction?.type === 'door'
    const { drawn, press, advance, settle, find } = createEngine({
      map: maps[0], maps, spawn: { x: 9, y: 0 },
      objectTypes: [isDoor || tileMap ? base : switchType],
      tilesets: [makeTileset(PROPS_ID, 'Props', 4, { tileMap: tileMap as never })],
      images: { '20:0': 'tile 0', '20:1': 'tile 1', '20:2': 'tile 2', '20:3': 'tile 3' },
    })
    change?.(find('a'))
    const names = () => drawn().map(({ name }) => name).filter((name) => name !== 'player')
    const before = names()
    press('d')
    advance(0.02)
    await settle()
    const start = names()
    advance(0.06)
    return { before, start, later: names() }
  }

  it.each([
    ['the first state', {}, undefined, ['tile 1']],
    ['the initial state', { initialStateId: 'b' }, undefined, ['tile 2']],
    ['a state that changed in the game', {}, (object: MapObject) => { object.properties.currentState = 'b' }, ['tile 2']],
  ])('shows %s', async (_name, properties, change, expected) => {
    expect(await cross(properties, change)).toEqual({ before: expected, start: expected, later: expected })
  })

  it.each([
    ['closed', ['tile 3']],
    ['open', []],
  ])('shows a legacy door that is %s like before the slide', async (currentState, expected) => {
    const door = {
      interaction: { type: 'door' as const },
      currentState,
      states: { closed: { sprite: { tileIndex: 3 }, collision: 'solid' as const }, open: { sprite: { tileIndex: 2 }, collision: 'passable' as const } },
    }
    // A closed door is solid. The player stands in it from the start, so the slide begins anyway.
    expect(await cross(door)).toEqual({ before: expected, start: expected, later: expected })
  })

  it('continues animations', async () => {
    const tileMap = { '1,0': { animated: true, frameCount: 2, frameDuration: 50 } }
    expect(await cross({}, undefined, tileMap)).toEqual({ before: ['tile 1'], start: ['tile 1'], later: ['tile 2'] })
  })
})
