import { describe, expect, it } from 'vitest'
import { makeEvent, makeMap, makeObject, makeObjectType } from '../../__tests__/harness/fixtures'
import type { EnemyType, GameMap, MapEvent, ObjectInstanceProperties } from '../../model/types'
import { findFlowProblems, findStartProblem } from '../gameFlow'

const BOX = { offsetX: 2, offsetY: 6, width: 12, height: 10 }
const START = { mapId: 1, x: 0, y: 0 }
const SPACE = { tilesets: [], tileHitboxes: new Map(), playerBoxes: { collisionBox: BOX } }
const SOLID = makeObjectType('solid', 'Rock', 0)
SOLID.config.defaultSolid = true

const wall = (x: number, y: number) => ({ collision: [{ x, y, tilesetId: null, tileIndex: 0 }] })
const placed = (id: string, x: number, y: number, properties: Partial<ObjectInstanceProperties> = {}) => {
  const object = makeObject(id, 'solid', x, y)
  return { ...object, properties: { ...object.properties, ...properties } }
}
const warpTo = (mapId: number, x: number, y: number) => makeEvent(1, 1, 1, { properties: { destination: { mapId, x, y } } })
const waiting = (id: number, triggerId: string, furtherTriggerIds?: string[]) => (
  makeEvent(id, id, 0, { type: 'message', name: 'sign', properties: { text: 'Hi', activation: 'on_trigger', listener: { triggerId, furtherTriggerIds } } })
)
const sender = (id: number, triggerId: string) => makeEvent(id, id, 1, { type: 'trigger', properties: { interaction: { type: 'trigger', triggerId } } })

type CheckOptions = Partial<Omit<Parameters<typeof findFlowProblems>[0], 'events' | 'maps'>> & {
  /** Of the village, or of several maps by ID. */
  events?: MapEvent[] | Map<number, MapEvent[]>
  village?: Partial<GameMap>
  cave?: GameMap | null
}

/** The problems of a project with the maps "Village" (1) and "Cave" (2). */
function check({ events = [], village = {}, cave = makeMap(2, 'Cave'), ...rest }: CheckOptions = {}) {
  const maps = [makeMap(1, 'Village', village), ...(cave ? [cave] : [])]
  return findFlowProblems({ ...SPACE, maps, events: events instanceof Map ? events : new Map([[1, events], [2, []]]), objectTypes: [SOLID], enemyTypes: [], gameStart: START, storyPhases: [], ...rest })
}
const texts = (options: CheckOptions) => check(options).map(({ severity, text }) => `${severity}: ${text}`)

describe('TESS-432: Game Start', () => {
  it.each([
    ['a missing map', undefined, { x: 0, y: 0 }, 'missing_map'],
    ['a cell outside of the map', makeMap(1, 'Village'), { x: 5, y: 0 }, 'outside'],
    ['a wall', makeMap(1, 'Village', {}, wall(1, 1)), { x: 1, y: 1 }, 'stuck'],
    ['the last cell', makeMap(1, 'Village', {}, wall(1, 1)), { x: 4, y: 3 }, null],
  ] as const)('on %s', (_name, map, cell, problem) => {
    expect(findStartProblem(cell, map, SPACE)).toBe(problem)
  })

  it('TESS-443: is only blocked by terrain at the feet', () => {
    const tall = { ...SPACE, playerBoxes: { collisionBox: { offsetX: 0, offsetY: 0, width: 12, height: 28 }, walkingArea: { offsetX: 0, offsetY: 20, width: 12, height: 8 } } }
    const map = makeMap(1, 'Village', {}, wall(1, 1))
    expect(findStartProblem({ x: 1, y: 2 }, map, tall)).toBeNull()
    expect(findStartProblem({ x: 1, y: 1 }, map, tall)).toBe('stuck')
    // Without its own walking area, the lower half of 14 px still fits below the wall.
    expect(findStartProblem({ x: 1, y: 2 }, map, { ...tall, playerBoxes: { collisionBox: tall.playerBoxes.collisionBox } })).toBeNull()
  })

  it('is not blocked while the size of the player is unknown', () => {
    expect(findStartProblem({ x: 1, y: 1 }, makeMap(1, 'Village', {}, wall(1, 1)), { ...SPACE, playerBoxes: null })).toBeNull()
  })

  it('is a blocker if it is missing or invalid, but only a warning on a solid object', () => {
    expect(check({ gameStart: null })).toMatchObject([{ severity: 'blocker', title: 'No Game Start', place: null }])
    expect(check({ gameStart: { ...START, mapId: 9 } })).toMatchObject([{ severity: 'blocker', place: null }])
    expect(check({ gameStart: { ...START, x: 9 } })).toMatchObject([{ severity: 'blocker', title: 'Game Start · Village, col 9, row 0', place: { mapId: 1 } }])
    expect(check({ village: { objects: [placed('rock', 0, 0)] } })).toMatchObject([{ severity: 'warning', place: { mapId: 1 } }])
    expect(check()).toEqual([])
  })
})

describe('TESS-432: warps', () => {
  it('names the event and where it is', () => {
    expect(check({ events: [warpTo(9, 0, 0)] })).toMatchObject([{ title: 'warp · Village, col 1, row 1', place: { mapId: 1, eventId: 1 } }])
  })

  it.each<[string, CheckOptions, string[]]>([
    ['a free cell', { events: [warpTo(2, 2, 2)] }, []],
    ['a deleted map', { events: [warpTo(2, 2, 2)], cave: null }, ['warning: The destination map no longer exists.']],
    ['a map that became smaller', { events: [warpTo(2, 4, 2)], cave: makeMap(2, 'Cave', { width: 4 }) }, ['warning: The arrival is outside of the map: Cave, col 4, row 2.']],
    ['a wall', { events: [warpTo(2, 2, 2)], cave: makeMap(2, 'Cave', {}, wall(2, 2)) }, ['warning: Solid terrain or the border blocks the arrival: Cave, col 2, row 2.']],
    ['a solid object', { events: [warpTo(2, 2, 2)], cave: makeMap(2, 'Cave', { objects: [placed('rock', 2, 2)] }) }, ['warning: An object or enemy can block the arrival, depending on the game: Cave, col 2, row 2.']],
    ['nothing', { events: [makeEvent(1, 1, 1)] }, ['warning: It has no destination.']],
    ['nothing, with an older interaction', { events: [makeEvent(1, 1, 1, { properties: { interaction: { type: 'trigger', triggerId: 'a' } } })] }, []],
  ])('to %s', (_name, options, expected) => {
    expect(texts(options)).toEqual(expected)
  })

  it('to an enemy can be blocked, but not to an object that spawns later', () => {
    const type = { id: 'slime', config: { collisionBox: BOX } } as EnemyType
    const withEnemy = makeMap(2, 'Cave', { enemies: [{ id: 'e', enemyTypeId: 'slime', x: 2, y: 2 }] as GameMap['enemies'] })
    expect(texts({ events: [warpTo(2, 2, 2)], cave: withEnemy, enemyTypes: [type] })).toHaveLength(1)
    const spawning = makeMap(2, 'Cave', { objects: [placed('rock', 2, 2, { listener: { triggerId: 'a', spawns: true } }), placed('lever', 0, 3, { emitter: { triggerId: 'a', condition: 'on_touched' } })] })
    expect(texts({ events: [warpTo(2, 2, 2)], cave: spawning })).toEqual([])
  })
})

describe('TESS-432: triggers', () => {
  it('of an event are missing if only the event itself or another map sends them', () => {
    const own = waiting(1, 'go')
    own.properties.interaction = { type: 'trigger', triggerId: 'go' }
    const events = new Map([[1, [own]], [2, [sender(2, 'go')]]])
    expect(texts({ events })).toEqual(['warning: It waits for a trigger that nothing on this map sends: go.'])
  })

  it('are found when an event, object or enemy of the map sends them', () => {
    const village = {
      objects: [placed('lever', 3, 3, { emitter: { triggerId: 'lever', condition: 'on_touched' } })],
      enemies: [{ id: 'e', enemyTypeId: 'slime', x: 2, y: 2, triggerId: 'boss' }] as GameMap['enemies'],
    }
    expect(texts({ village, events: [waiting(1, 'plate', ['lever', 'boss']), sender(2, 'plate')] })).toEqual([])
    expect(texts({ events: [waiting(1, 'plate', ['lever', 'boss']), sender(2, 'plate')] })).toEqual(['warning: It waits for a trigger that nothing on this map sends: lever, boss.'])
  })

  it('are not chosen yet', () => {
    expect(texts({ events: [waiting(1, '')] })).toEqual(['warning: It waits for a trigger, but none is chosen.'])
  })

  it('of an object are checked too, also of an older one', () => {
    const objects = [placed('door', 2, 2, { listener: { triggerId: 'gone' } }), placed('old', 3, 2, { respondsToTriggerId: 'lost' } as object)]
    expect(check({ village: { objects } })).toMatchObject([
      { title: 'Rock · Village, col 2, row 2', place: { mapId: 1, objectId: 'door' } },
      { title: 'Rock · Village, col 3, row 2', place: { mapId: 1, objectId: 'old' } },
    ])
  })

  it('are not checked on a map whose events are not loaded', () => {
    expect(check({ village: { objects: [placed('door', 2, 2, { listener: { triggerId: 'gone' } })] }, events: new Map() })).toEqual([])
  })
})

describe('TESS-439: return trips', () => {
  const back = (id = 1, x = 1) => makeEvent(id, x, 1, { properties: { destination: { mapId: 2, x: 2, y: 2 }, bidirectional: true } })
  const atArrival = (overrides: Partial<MapEvent>) => new Map([[1, [back()]], [2, [makeEvent(9, 2, 2, { mapId: 2, ...overrides })]]])
  const replaced = 'warning: Return trip: Another warp on the arrival tile is used instead: Cave, col 2, row 2.'

  it.each<[string, CheckOptions, string[]]>([
    ['a free source', { events: [back()] }, []],
    ['a source in a wall', { events: [back()], village: makeMap(1, 'Village', {}, wall(1, 1)) }, ['warning: Return trip: Solid terrain or the border blocks the arrival: Village, col 1, row 1.']],
    ['a one-way source in a wall', { events: [warpTo(2, 2, 2)], village: makeMap(1, 'Village', {}, wall(1, 1)) }, []],
    ['a missing destination', { events: [back()], cave: null }, ['warning: The destination map no longer exists.']],
    ['a message at the arrival', { events: atArrival({ type: 'message' }) }, []],
    ['a warp to another place at the arrival', { events: atArrival({ properties: { destination: { mapId: 2, x: 0, y: 0 } } }) }, [replaced]],
    ['a warp to the source at the arrival', { events: atArrival({ properties: { destination: { mapId: 1, x: 1, y: 1 } } }) }, []],
    ['two sources with the same arrival', { events: [back(1), back(2, 3)] }, [replaced]],
  ])('to %s', (_name, options, expected) => {
    expect(texts(options)).toEqual(expected)
  })
})

describe('TESS-452: NPCs', () => {
  const npcs = [{ id: 'npc', spriteId: 5, x: 1, y: 1, facing: 'down' as const }]

  it('block Game Start in their cell only', () => {
    const map = makeMap(1, 'Village', { npcs })
    expect(findStartProblem({ x: 1, y: 1 }, map, SPACE)).toBe('npc')
    expect(findStartProblem({ x: 1, y: 2 }, map, SPACE)).toBeNull()
    expect(findStartProblem({ x: 1, y: 1 }, { ...map, ...makeMap(1, 'Village', { npcs }, wall(1, 1)) }, SPACE)).toBe('stuck')
    expect(texts({ village: { npcs }, gameStart: { mapId: 1, x: 1, y: 1 } })).toEqual(['blocker: An NPC is in the same place, so the player would be stuck.'])
  })

  it('block the arrival of a warp', () => {
    expect(texts({ events: [warpTo(2, 1, 1)], cave: makeMap(2, 'Cave', { npcs }) })).toEqual(['warning: An NPC blocks the arrival: Cave, col 1, row 1.'])
    expect(texts({ events: [warpTo(2, 2, 1)], cave: makeMap(2, 'Cave', { npcs }) })).toEqual([])
  })
})

describe('TESS-495: events that advance the story', () => {
  const storyPhases = [{ id: 'search', name: 'Search' }, { id: 'homecoming', name: 'Homecoming' }]
  const milestone = (fromPhase?: string, properties = {}) => makeEvent(1, 1, 1, { type: 'advance_story', properties: { activation: 'on_enter', ...(fromPhase && { fromPhase }), ...properties } })

  it.each([
    ['standard', []],
    ['search', []],
    ['homecoming', ['warning: No phase follows the chosen one.']],
    ['deleted', ['warning: Choose the phase from which the story goes on.']],
    [undefined, ['warning: Choose the phase from which the story goes on.']],
  ])('from the phase %s', (fromPhase, expected) => {
    expect(texts({ events: [milestone(fromPhase)], storyPhases })).toEqual(expected)
  })

  it('cannot run without named phases', () => {
    expect(texts({ events: [milestone('standard')] })).toEqual(['warning: The story has no named phase to go on to.'])
  })

  it('can wait for an enemy that only a later phase adds', () => {
    const none = { added: [], changed: [], removed: [] }
    const boss = { id: 'boss', enemyTypeId: 'boss', x: 3, y: 3, facing: 'down' as const, triggerId: 'won', returns: 'never' as const }
    const events = [milestone('search', { activation: 'on_trigger', listener: { triggerId: 'won' } })]
    expect(texts({ events, storyPhases })).toEqual(['warning: It waits for a trigger that nothing on this map sends: won.'])
    expect(texts({ events, storyPhases, village: { phases: [{ phaseId: 'search', npcs: none, objects: none, enemies: { ...none, added: [boss] } }] } })).toEqual([])
  })
})

it('TESS-509: an event for the defeat of all enemies needs an enemy in any phase', () => {
  const events = [makeEvent(5, 0, 0, { type: 'sound', name: 'After battle', properties: { activation: 'on_all_defeated' } })]
  const problem = 'warning: Runs when all enemies are defeated, but this map has none.'
  expect(texts({ events })).toContain(problem)
  expect(texts({ events, village: { enemies: [{ id: 'a', enemyTypeId: '1', x: 1, y: 1, facing: 'down', returns: 'never' }] } })).not.toContain(problem)
})
