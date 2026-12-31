import { describe, expect, it } from 'vitest'
import { makeEnemyType, makeMap, makeObject, makeObjectType, makeTileGroup, makeTileset, PROPS_ID, TERRAIN_ID } from '../../__tests__/harness/fixtures'
import { changeEnemy, eraseEnemiesInArea, findBlockedEnemies, moveEnemy, NEW_ENEMY_CONFIG, placeEnemy } from '../enemies'
import type { GameMap, LayerType, PlacedEnemy, TileCell, TileHitbox } from '../types'

const enemy = (id: string, x: number, y: number): PlacedEnemy => ({ id, enemyTypeId: '7', x, y, facing: 'left', returns: 'on_room_exit' })
const mapWith = (...enemies: PlacedEnemy[]) => makeMap(1, 'Map', { width: 5, height: 4, enemies })
const outside = [[-1, 0], [0, -1], [5, 0], [0, 4]]

describe('placing', () => {
  it('replaces the enemy in the same cell and keeps the others', () => {
    const map = mapWith(enemy('a', 1, 1), enemy('b', 2, 1))
    expect(placeEnemy(map, enemy('c', 1, 1)).enemies).toEqual([enemy('b', 2, 1), enemy('c', 1, 1)])
    expect(map.enemies).toHaveLength(2)
  })

  it('works in the last cell, but not outside the map', () => {
    const map = mapWith()
    expect(placeEnemy(map, enemy('a', 4, 3)).enemies).toHaveLength(1)
    for (const [x, y] of outside) expect(placeEnemy(map, enemy('a', x, y))).toBe(map)
  })
})

describe('moving', () => {
  it('keeps everything but the position', () => {
    expect(moveEnemy(mapWith(enemy('a', 1, 1)), 'a', { x: 4, y: 3 }).enemies).toEqual([enemy('a', 4, 3)])
  })

  it('changes nothing for an occupied cell, its own cell, a place outside or an unknown enemy', () => {
    const map = mapWith(enemy('a', 1, 1), enemy('b', 2, 1))
    expect(moveEnemy(map, 'a', { x: 2, y: 1 })).toBe(map)
    expect(moveEnemy(map, 'a', { x: 1, y: 1 })).toBe(map)
    for (const [x, y] of outside) expect(moveEnemy(map, 'a', { x, y })).toBe(map)
    expect(moveEnemy(map, 'z', { x: 0, y: 0 })).toBe(map)
  })
})

it('changes the type and the direction', () => {
  const map = mapWith(enemy('a', 1, 1))
  expect(changeEnemy(map, 'a', { enemyTypeId: '8', facing: 'up' }).enemies).toEqual([{ ...enemy('a', 1, 1), enemyTypeId: '8', facing: 'up' }])
  expect(changeEnemy(map, 'z', { facing: 'up' })).toBe(map)
})

it('deletes the enemies of an area, whatever the direction it was dragged in', () => {
  const map = mapWith(enemy('a', 1, 1), enemy('b', 3, 2), enemy('c', 4, 3))
  expect(eraseEnemiesInArea(map, { start: { x: 3, y: 2 }, end: { x: 1, y: 1 } }).enemies).toEqual([enemy('c', 4, 3)])
  expect(eraseEnemiesInArea(map, { start: { x: 0, y: 0 }, end: { x: 0, y: 3 } })).toBe(map)
})

describe('enemies that cannot stand at their place', () => {
  const boxOf = (width: number, height: number) => [makeEnemyType('7', 'Slime', { config: { ...NEW_ENEMY_CONFIG, collisionBox: { width, height, offsetX: 2, offsetY: 6 } } })]
  const solidTileset = (hitbox?: TileHitbox) => makeTileset(TERRAIN_ID, 'Terrain', 1, {
    groups: [{ ...makeTileGroup('g', 'Rock', 'wall', 1, 1, ['0,0'], { tileOverrides: { 1: { hitbox } } }), tileRefs: [{ tileId: 1, x: 0, y: 0 }] }],
  })
  const cell = (x: number, y: number): TileCell => ({ x, y, tilesetId: TERRAIN_ID, tileIndex: 0 })
  const blocked = (tiles: Partial<Record<LayerType, TileCell[]>>, { box = [12, 10], hitbox, at = [1, 1], map = {} }: { box?: [number, number]; hitbox?: TileHitbox; at?: [number, number]; map?: Partial<GameMap> } = {}) => (
    findBlockedEnemies(makeMap(1, 'Map', { width: 5, height: 4, enemies: [enemy('a', ...at)], ...map }, tiles), boxOf(...box), [], [solidTileset(hitbox)]).get('a') ?? null
  )

  it('finds a solid tile and a painted collision in the cell', () => {
    expect(blocked({})).toBeNull()
    expect(blocked({ background: [cell(1, 1)] })).toBe('solid')
    expect(blocked({ collision: [cell(1, 1)] })).toBe('solid')
  })

  it('TESS-452: finds an NPC in the cell', () => {
    const npc = { id: 'npc', spriteId: 5, x: 1, y: 1, facing: 'down' as const }
    expect(blocked({}, { map: { npcs: [npc] } })).toBe('solid')
    expect(blocked({}, { map: { npcs: [{ ...npc, x: 2 }] } })).toBeNull()
  })

  it('looks at the next cells only if the box reaches into them', () => {
    expect(blocked({ background: [cell(2, 1), cell(1, 2)] }, { box: [16, 16] })).toBeNull()
    expect(blocked({ background: [cell(2, 1)] }, { box: [17, 16] })).toBe('solid')
    expect(blocked({ background: [cell(1, 2)] }, { box: [16, 17] })).toBe('solid')
  })

  it('uses the hitbox of the tile', () => {
    const hitbox = { offsetX: 12, offsetY: 0, width: 4, height: 16 }
    expect(blocked({ background: [cell(1, 1)] }, { hitbox })).toBeNull()
    expect(blocked({ background: [cell(1, 1)] }, { hitbox, box: [13, 10] })).toBe('solid')
  })

  it('finds a box that leaves the map', () => {
    expect(blocked({}, { at: [4, 3], box: [16, 16] })).toBeNull()
    expect(blocked({}, { at: [4, 3], box: [17, 16] })).toBe('border')
    expect(blocked({}, { at: [4, 3], box: [16, 17] })).toBe('border')
  })

  it('TESS-544: also checks an enemy whose type is missing', () => {
    const map = makeMap(1, 'Map', { width: 5, height: 4, enemies: [enemy('a', 1, 1), enemy('b', 3, 3)] }, { collision: [cell(1, 1)] })
    expect([...findBlockedEnemies(map, [], [], [])]).toEqual([['a', 'solid']])
  })

  it('finds a solid object', () => {
    const map = makeMap(1, 'Map', { width: 5, height: 4, enemies: [enemy('a', 1, 1), enemy('b', 3, 3)], objects: [makeObject('o', '100', 1, 1)] })
    const crate = makeObjectType('100', 'Crate', 0)
    const solidCrate = { ...crate, config: { ...crate.config, defaultSolid: true } }
    expect([...findBlockedEnemies(map, boxOf(12, 10), [solidCrate], [makeTileset(PROPS_ID, 'Props', 1)])]).toEqual([['a', 'solid']])
  })
})
