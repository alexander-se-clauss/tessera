import { describe, expect, it } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { GameMap } from '../../../model/types'
import { canEnter, crossingDirection, entryPosition } from '../mapCrossing'
import { PlayerEntity } from '../PlayerEntity'
import type { ScreenTransitionDirection } from '../types'

/** 96x64 px, with tiles that are not square. */
const MAP = { width: 6, height: 2, tileWidth: 16, tileHeight: 32 }
const box = (x: number, y: number) => ({ x, y, width: 12, height: 10 })
const holding = (keys: string) => ({ isDown: (key: string) => keys.includes(key) })

describe('crossingDirection', () => {
  it.each<[ScreenTransitionDirection, string, number[], number[]]>([
    ['east', 'd', [84, 20], [83.5, 20]],
    ['west', 'a', [0, 20], [0.5, 20]],
    ['south', 's', [40, 54], [40, 53.5]],
    ['north', 'w', [40, 0], [40, 0.5]],
  ])('%s needs the key and the border', (direction, key, [x, y], [insideX, insideY]) => {
    expect(crossingDirection(holding(key), box(x, y), MAP)).toBe(direction)
    expect(crossingDirection(holding(key), box(insideX, insideY), MAP)).toBeNull()
    expect(crossingDirection(holding(''), box(x, y), MAP)).toBeNull()
  })

  it.each([['wasd', 'east'], ['was', 'west'], ['ws', 'south'], ['w', 'north']])('prefers one of the keys %s: %s', (keys, expected) => {
    // A box that is as large as the map is at all borders.
    expect(crossingDirection(holding(keys), { x: 0, y: 0, width: 96, height: 64 }, MAP)).toBe(expected)
  })

  it('ignores the border of a direction with lower priority', () => {
    expect(crossingDirection(holding('sd'), box(40, 54), MAP)).toBeNull()
  })
})

it.each<[ScreenTransitionDirection, { x: number; y: number }]>([
  ['east', { x: 0, y: 20 }], ['west', { x: 84, y: 20 }], ['south', { x: 40, y: 0 }], ['north', { x: 40, y: 54 }],
])('the player enters in the %s at the opposite border', (direction, expected) => {
  expect(entryPosition(direction, box(40, 20), MAP)).toEqual(expected)
})

describe('canEnter', () => {
  const crate = makeObjectType('crate', 'crate', 0)
  const types = new Map([['crate', { ...crate, config: { ...crate.config, defaultSolid: true } }]])
  const player = new PlayerEntity(16, 16, { spriteId: 1, moveSpeed: 4, pushDuration: 0.15, invincibleDuration: 0.8, collisionBox: { offsetX: 2, offsetY: 6, width: 12, height: 10 }, walkingArea: { offsetX: 2, offsetY: 6, width: 12, height: 10 } }, {
    id: '1', projectId: '1', name: 'Hero', imageUrl: '', blockedColors: [], actions: [], baseFrameWidth: 16, baseFrameHeight: 16, columns: 1, rows: 1, states: [], createdAt: '', updatedAt: '',
  })
  /** 80x64 px. */
  const enter = (x: number, y: number, map: Partial<GameMap> = {}, tiles: Parameters<typeof makeMap>[3] = {}) =>
    canEnter(player, { x, y }, makeMap(2, 'Next', map, tiles), new Map([['1:5', { offsetX: 0, offsetY: 0, width: 8, height: 16 }]]), types)

  it.each([[0, 0, true], [68, 54, true], [68.5, 0, false], [0, 54.5, false], [-0.5, 0, false], [0, -0.5, false]])('at %s,%s inside of the map: %s', (x, y, expected) => {
    expect(enter(x, y)).toBe(expected)
  })

  it('needs a place without solid tiles and objects', () => {
    const wall = { collision: [{ x: 1, y: 0, tilesetId: null, tileIndex: 0 }] }
    expect([enter(4, 0, {}, wall), enter(5, 0, {}, wall)]).toEqual([true, false])

    const halfTile = { background: [{ x: 0, y: 0, tilesetId: 1, tileIndex: 5 }] }
    expect([enter(8, 0, {}, halfTile), enter(7, 0, {}, halfTile)]).toEqual([true, false])

    const solid = makeObject('a', 'crate', 0, 1)
    expect([enter(0, 6, { objects: [solid] }), enter(0, 7, { objects: [solid] })]).toEqual([true, false])
    const passable = { ...solid, properties: { ...solid.properties, solidOverride: false } }
    expect(enter(0, 7, { objects: [passable] })).toBe(true)
  })
})
