// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeEvent, makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import { makeFrame, makeState } from '../../../__tests__/harness/spriteDialog'
import { NO_EDITS, type PhaseEdits } from '../../../model/phases'
import type { GameMap, MapObject, PlacedEnemy, PlacedNpc } from '../../../model/types'
import { createEngine, groupMap, TILE } from './harness/createEngine'
import { enemy, kind, sprite, SWORD } from './harness/enemies'

const storyPhases = [{ id: 'search', name: 'Search' }, { id: 'homecoming', name: 'Homecoming' }]
const phase = (edits: Partial<PhaseEdits>, phaseId = 'search'): PhaseEdits => ({ phaseId, objects: NO_EDITS, enemies: NO_EDITS, npcs: NO_EDITS, ...edits })

const npc = (id: string, x: number, y: number): PlacedNpc => ({ id, spriteId: 5, x, y, facing: 'down' })
const boss = (changes: Partial<PlacedEnemy> = {}): PlacedEnemy => ({ ...enemy('boss', 2, 1), id: 'boss', returns: 'never', ...changes })

const placed = (id: string, objectTypeId: string, x: number, y: number, properties: Partial<MapObject['properties']>): MapObject => {
  const object = makeObject(id, objectTypeId, x, y)
  return { ...object, properties: { ...object.properties, ...properties } }
}

const crate = makeObjectType('crate', 'crate', 0)
const wall = makeObjectType('wall', 'wall', 0)
wall.config.defaultSolid = true
const chest = { interaction: { type: 'collect' as const, lootType: 'rupee' as const, lootAmount: 5 } }

const npcSprites = new Map([[5, { sprite: { ...sprite, states: [makeState('idle', [makeFrame(0, 0)])] }, image: { name: 'npc' } as unknown as HTMLCanvasElement }]])

function start(map: Partial<GameMap>, options: Parameters<typeof createEngine>[0] = {}) {
  const game = createEngine({
    map: makeMap(1, 'Test', { width: 7, height: 7, ...map }), storyPhases, objectTypes: [crate, wall], npcSprites,
    enemyKinds: new Map([['boss', kind({ type: 'stand' })], ['biter', kind({ type: 'stand' }, { touchDamage: 1 })]]), ...options,
  })
  const { engine, player } = game
  return {
    ...game,
    next: () => {
      engine.advanceStory(engine.storyPhaseId)
      game.advance(0.02)
    },
    walk: (key: string, seconds: number) => {
      game.press(key)
      game.advance(seconds)
      game.release(key)
    },
    place: () => [player.walkingArea.x, player.walkingArea.y].map((value) => Math.round((value / TILE) * 4) / 4),
    put: (x: number, y: number) => player.setPosition(x * TILE, y * TILE),
    enemies: () => engine['enemies'].map(({ id, collisionX, collisionY }) => [id, collisionX / TILE, collisionY / TILE]),
    npcs: () => game.drawn().filter(({ name }) => name === 'npc').map(({ x, y }) => [x / TILE, y / TILE]),
    die: () => {
      player.invincibleTimer = 0
      engine['hurt'](6)
      game.advance(0.02)
    },
  }
}

describe('TESS-503: NPCs', () => {
  const moved = { npcs: [npc('scout', 2, 1)], phases: [phase({ npcs: { ...NO_EDITS, changed: [{ id: 'scout', fields: { x: 5, y: 1 } }] } })] }

  it('frees the old cell of a moved NPC, and the new one blocks', () => {
    const { next, walk, place, npcs } = start(moved, { spawn: { x: 0, y: 1 } })
    walk('d', 1)
    expect(place()).toEqual([1, 1])
    next()
    expect(npcs()).toEqual([[5, 1]])
    walk('d', 2)
    expect(place()).toEqual([4, 1])
  })

  it('makes the new cell interactive, and the old one not', () => {
    const message = makeEvent(1, 6, 6, { type: 'message', properties: { text: 'Hi' } })
    const talker = (id: string, x: number): PlacedNpc => ({ ...npc(id, x, 1), messageId: message.id })
    const { engine, next, put, player, tap, advance } = start({ npcs: [talker('scout', 2)], phases: moved.phases }, { events: [message] })
    const talksAt = (x: number) => {
      put(x - 1, 1)
      player.direction = 'right'
      advance(0.02)
      tap('k')
      advance(0.02)
      return engine['dialogue'].isOpen
    }
    next()
    expect(talksAt(2)).toBe(false)
    expect(talksAt(5)).toBe(true)
  })

  it('lets a player out of the cell of a new NPC, which blocks afterwards', () => {
    const { next, walk, place } = start({ phases: [phase({ npcs: { ...NO_EDITS, added: [npc('guard', 4, 1)] } })] }, { spawn: { x: 4, y: 1 } })
    next()
    walk('a', 0.5)
    expect(place()).toEqual([2, 1])
    walk('d', 1)
    expect(place()).toEqual([3, 1])
  })
})

describe('TESS-498: conversations', () => {
  const says = (id: number, text: string, properties = {}) => makeEvent(id, 2, 1, { type: 'message', properties: { text, ...properties } })
  const elder = (messageId: number | null): PlacedNpc => ({ ...npc('elder', 2, 1), messageId })
  const link = (messageId: number | null, phaseId = 'search') => phase({ npcs: { ...NO_EDITS, changed: [{ id: 'elder', fields: { messageId } }] } }, phaseId)
  const talk = (map: Partial<GameMap>, events: ReturnType<typeof says>[]) => {
    const game = start(map, { events, spawn: { x: 1, y: 1 } })
    const say = vi.spyOn(game.engine as unknown as { say: (text: string) => void }, 'say').mockImplementation(() => {})
    game.player.direction = 'right'
    return {
      ...game,
      /** What the player hears with one press. */
      hear: () => {
        say.mockClear()
        game.tap('k')
        game.advance(0.02)
        return say.mock.calls.map(([text]) => text)
      },
    }
  }

  it('says the line of the phase, which later phases inherit', () => {
    const { hear, next } = talk({ npcs: [elder(1)], phases: [link(2)] }, [says(1, 'Hello'), says(2, 'Find her')])
    expect(hear()).toEqual(['Hello'])
    next()
    expect(hear()).toEqual(['Find her'])
    next()
    expect(hear()).toEqual(['Find her'])
  })

  it('stays silent, and no message of another phase becomes a sign in its cell', () => {
    const { hear, next } = talk({ npcs: [elder(1)], phases: [link(null), link(2, 'homecoming')] }, [says(1, 'Hello'), says(2, 'Welcome')])
    next()
    expect(hear()).toEqual([])
    next()
    expect(hear()).toEqual(['Welcome'])
  })

  it('shows no message at the place of a removed speaker, but a real sign', () => {
    const removed = [phase({ npcs: { ...NO_EDITS, removed: ['elder'] } })]
    const silent = talk({ npcs: [elder(1)], phases: removed }, [says(1, 'Hello')])
    silent.next()
    expect(silent.hear()).toEqual([])
    const sign = talk({ npcs: [elder(1)], phases: removed }, [says(1, 'Hello'), says(3, 'Village')])
    sign.next()
    expect(sign.hear()).toEqual(['Village'])
  })

  it('does not show a copy that nobody says any more', () => {
    expect(talk({}, [says(2, 'Find her', { onlySpoken: true })]).hear()).toEqual([])
  })

  it('keeps an inherited message used, and says a new one once', () => {
    const { hear, next } = talk({ npcs: [elder(1)], phases: [phase({ npcs: { ...NO_EDITS, changed: [{ id: 'elder', fields: { facing: 'up' } }] } }), link(2, 'homecoming')] },
      [says(1, 'Hello', { oneTime: true }), says(2, 'Welcome', { oneTime: true })])
    expect([hear(), hear()]).toEqual([['Hello'], []])
    next()
    expect(hear()).toEqual([])
    next()
    expect([hear(), hear()]).toEqual([['Welcome'], []])
  })
})

describe('TESS-503: objects', () => {
  it('removes a barrier at once, without its triggers', () => {
    const { engine, next, walk, place, find } = start({
      objects: [placed('gate', 'wall', 2, 1, { emitter: { triggerId: 'gone', condition: 'on_collected' } })],
      phases: [phase({ objects: { ...NO_EDITS, removed: ['gate'] } })],
    }, { spawn: { x: 1, y: 1 } })
    const fire = vi.spyOn(engine as unknown as { fireTrigger: () => void }, 'fireTrigger')
    walk('d', 0.5)
    expect(place()).toEqual([1, 1])
    next()
    expect(find('gate')).toBeUndefined()
    walk('d', 0.5)
    expect(place()[0]).toBeGreaterThan(2)
    expect(fire).not.toHaveBeenCalled()
  })

  it('lets a player out of a new solid object', () => {
    const { next, walk, place } = start({ phases: [phase({ objects: { ...NO_EDITS, added: [makeObject('gate', 'wall', 4, 1)] } })] }, { spawn: { x: 4, y: 1 } })
    next()
    walk('a', 0.5)
    walk('d', 1)
    expect(place()).toEqual([3, 1])
  })

  it('keeps a looted chest empty when it moves, and fills it only with explicit loot', () => {
    const { engine, find, next, state } = start({
      objects: [placed('chest', 'crate', 3, 3, chest)],
      phases: [
        phase({ objects: { ...NO_EDITS, changed: [{ id: 'chest', fields: { x: 4, y: 4 } }] } }),
        phase({ objects: { ...NO_EDITS, changed: [{ id: 'chest', fields: { properties: { interaction: { ...chest.interaction, lootAmount: 7 } } } }] } }, 'homecoming'),
      ],
    })
    engine['lootObject'](find('chest'))
    next()
    expect(find('chest')).toMatchObject({ x: 4, y: 4, properties: { interaction: null } })
    expect(state.inventory.rupees).toBe(5)
    next()
    expect(find('chest').properties.interaction).toMatchObject({ lootAmount: 7 })
  })

  it('keeps collected loot away, also if the phase moves it', () => {
    const { engine, find, next } = start({
      objects: [placed('coin', 'crate', 3, 3, chest)], phases: [phase({ objects: { ...NO_EDITS, changed: [{ id: 'coin', fields: { x: 4, y: 4 } }] } })],
    })
    engine['collectObject'](find('coin'))
    next()
    expect(find('coin')).toBeUndefined()
  })

  it('keeps what the player did with an object that the phase does not change', () => {
    const { find, next } = start({ objects: [makeObject('box', 'crate', 3, 3)], phases: [phase({ objects: { ...NO_EDITS, added: [makeObject('new', 'crate', 5, 5)] } })] })
    const box = find('box')
    box.x = 1
    next()
    expect(find('box')).toBe(box)
    expect(box.x).toBe(1)
    expect(find('new')).toMatchObject({ x: 5, y: 5 })
  })

  it('goes back to the placement of the phase after a respawn', () => {
    const { engine, find, next, die } = start({
      objects: [placed('box', 'crate', 3, 3, { resetBehavior: 'on_respawn' })],
      phases: [phase({ objects: { ...NO_EDITS, changed: [{ id: 'box', fields: { x: 4, y: 4 } }], added: [placed('new', 'crate', 5, 5, { resetBehavior: 'on_respawn' })] } })],
    })
    next()
    find('box').x = 0
    find('new').x = 0
    die()
    expect(engine.storyPhaseId).toBe('search')
    expect([find('box'), find('new')]).toMatchObject([{ x: 4, y: 4 }, { x: 5, y: 5 }])
  })
})

describe('TESS-503: enemies', () => {
  it('keeps a defeated boss away when the phase moves it, and lets it finish its last frames', () => {
    const dying = { ...sprite, states: [...sprite.states, makeState('die', [makeFrame(0, 0, { duration: 500 })])] }
    const game = start({
      enemies: [boss({ triggerId: 'won' })], phases: [phase({ enemies: { ...NO_EDITS, changed: [{ id: 'boss', fields: { x: 5, y: 5 } }] } })],
    }, {
      ...SWORD, spawn: { x: 1, y: 1 }, enemyKinds: new Map([['boss', kind({ type: 'stand' }, { sprite: dying })]]),
      events: [makeEvent(1, 6, 6, { type: 'advance_story', properties: { activation: 'on_trigger', listener: { triggerId: 'won' }, fromPhase: 'standard' } })],
    })
    game.player.direction = 'right'
    game.tap('j')
    game.advance(0.1)
    expect(game.engine.storyPhaseId).toBe('search')
    expect(game.enemies()).toEqual([['boss', 2, 1]])
    game.advance(1)
    expect(game.enemies()).toEqual([])
    game.die()
    expect(game.enemies()).toEqual([])
  })

  it('moves a living enemy once, and leaves the others where they are', () => {
    const { engine, enemies, next } = start({
      enemies: [boss(), boss({ id: 'other', x: 4, y: 4 })], phases: [phase({ enemies: { ...NO_EDITS, changed: [{ id: 'boss', fields: { x: 5, y: 5 } }, { id: 'other', fields: { triggerId: 'won' } }] } })],
    })
    const other = engine['enemies'][1]
    next()
    expect(enemies()).toEqual([['other', 4, 4], ['boss', 5, 5]])
    expect(engine['enemies'][0]).toBe(other)
    expect(other.triggerId).toBe('won')
  })

  it('removes an enemy without its trigger, and it no longer blocks', () => {
    const { engine, enemies, next, walk, place } = start({ enemies: [boss({ triggerId: 'won' })], phases: [phase({ enemies: { ...NO_EDITS, removed: ['boss'] } })] }, { spawn: { x: 1, y: 1 } })
    const fire = vi.spyOn(engine as unknown as { fireTrigger: () => void }, 'fireTrigger')
    next()
    expect(enemies()).toEqual([])
    walk('d', 0.5)
    expect(place()[0]).toBeGreaterThan(2)
    expect(fire).not.toHaveBeenCalled()
  })

  it('waits with a new enemy until the player is gone', () => {
    const { enemies, next, put, advance, state } = start({ phases: [phase({ enemies: { ...NO_EDITS, added: [boss({ enemyTypeId: 'biter' })] } })] }, { spawn: { x: 2, y: 1 } })
    const health = state.health.currentHalfHearts
    next()
    advance(0.5)
    expect([enemies(), state.health.currentHalfHearts]).toEqual([[], health])
    put(5, 5)
    advance(0.02)
    expect(enemies()).toEqual([['boss', 2, 1]])
  })
})

describe('TESS-503: several maps', () => {
  const second = groupMap(2, 1, 0, {
    npcs: [npc('scout', 3, 3)], enemies: [boss({ x: 5, y: 5 })],
    phases: [phase({ npcs: { ...NO_EDITS, removed: ['scout'] }, enemies: { ...NO_EDITS, added: [boss({ id: 'guard', x: 1, y: 5 })] } })],
  })
  const first = groupMap(1, 0, 0, { npcs: [npc('elder', 3, 3)], phases: [phase({ npcs: { ...NO_EDITS, changed: [{ id: 'elder', fields: { x: 4, y: 4 } }] } })] })
  const setup = () => {
    const game = start(first, { maps: [first, second], map: first })
    const warp = async (mapId: number) => {
      void game.engine['warp']({ mapId, x: 0, y: 0 })
      await game.settle()
    }
    return { ...game, warp, travel: async (mapId: number) => { await warp(mapId); game.advance(0.5) } }
  }

  it.each([['for the first time', false], ['again', true]])('shows the phase on a map that is entered %s', async (_name, isCached) => {
    const { travel, next, npcs, enemies, mapId } = setup()
    if (isCached) {
      await travel(2)
      expect(npcs()).toEqual([[3, 3]])
      await travel(1)
    }
    next()
    await travel(2)
    expect(mapId()).toBe(2)
    expect(npcs()).toEqual([])
    expect(enemies()).toEqual([['boss', 5, 5], ['guard', 1, 5]])
    await travel(1)
    expect(npcs()).toEqual([[4, 4]])
  })

  it('changes the map that the player is about to enter', async () => {
    const { engine, warp, advance, npcs, enemies, mapId } = setup()
    await warp(2)
    engine.advanceStory(null)
    advance(0.5)
    expect(mapId()).toBe(2)
    expect(npcs()).toEqual([])
    expect(enemies()).toEqual([['boss', 5, 5], ['guard', 1, 5]])
  })

  it('changes both maps while the player walks from one to the other', async () => {
    const { engine, put, press, release, advance, settle, npcs, enemies, mapId } = setup()
    put(engine['map'].width - 1, 0)
    press('d')
    advance(0.1)
    await settle()
    advance(0.02)
    release('d')
    expect(engine['activeTransition']).not.toBeNull()
    engine.advanceStory(null)
    advance(2)
    expect(mapId()).toBe(2)
    expect(npcs()).toEqual([])
    expect(enemies()).toEqual([['boss', 5, 5], ['guard', 1, 5]])
  })

  it('begins in Standard again after a restart, because the saved map is not changed', () => {
    const saved = structuredClone(first)
    const { next, npcs } = setup()
    next()
    expect(npcs()).toEqual([[4, 4]])
    expect(first).toEqual(saved)
    expect(setup().npcs()).toEqual([[3, 3]])
  })
})
