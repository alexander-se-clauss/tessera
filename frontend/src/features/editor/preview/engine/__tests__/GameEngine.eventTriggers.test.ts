// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeEvent, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { MapObject, ObjectInstanceProperties, ObjectType, PlacedEnemy } from '../../../model/types'
import { createEngine, groupMap, TILE } from './harness/createEngine'
import { enemy, kind, SWORD } from './harness/enemies'

const FRAME = 0.02
const plain = makeObjectType('door', 'door', 0)
const door: ObjectType = {
  ...plain,
  config: {
    ...plain.config, isStateful: true,
    stateDefs: [
      { id: 'closed', name: 'Closed', sprite: { tileIndex: 0 }, collision: 'solid' },
      { id: 'open', name: 'Open', sprite: { tileIndex: 0 }, collision: 'passable' },
    ],
  },
}

type Properties = Record<string, unknown>
const sends = (triggerId: string) => ({ interaction: { type: 'trigger', triggerId } })
const waitsFor = (triggerId: string, ...furtherTriggerIds: string[]) => ({ activation: 'on_trigger', listener: { triggerId, furtherTriggerIds } })
const CHECKPOINT = { interaction: null }

function object(id: string, x: number, properties: Partial<ObjectInstanceProperties>): MapObject {
  const base = makeObject(id, 'door', x, 0)
  return { ...base, properties: { ...base.properties, ...properties } }
}

/** The events are in the row 3 of the map 1, away from the player. The map 2 is to the right of it. */
function setup({ events = [], objects = [], enemies = [], objectType = door }: { events?: Array<Properties & { type?: string }>; objects?: MapObject[]; enemies?: PlacedEnemy[]; objectType?: ObjectType }) {
  const maps = [groupMap(1, 0, 0, { objects, enemies }), groupMap(2, 1, 0)]
  const game = createEngine({
    map: maps[0], maps, objectTypes: [objectType], ...SWORD, spawn: { x: 1, y: 1 },
    events: events.map(({ type = 'trigger', ...properties }, index) => makeEvent(index + 1, index, 3, { type: type as 'trigger', properties })),
    enemyKinds: new Map([['boss', kind({ type: 'stand' })]]),
  })
  const spy = vi.spyOn(game.engine as unknown as { fireTrigger: (id?: string | null) => void }, 'fireTrigger')
  return {
    ...game,
    sent: () => spy.mock.calls.flatMap(([id]) => id ?? []),
    fire: (...ids: string[]) => { for (const id of ids) game.engine['fireTrigger'](id) },
    state: (id: string) => game.find(id).properties.currentState ?? 'closed',
    checkpoint: () => game.engine['checkpoint']?.position ?? null,
    strike() {
      game.player.direction = 'right'
      game.tap('j')
      game.advance(0.3)
    },
    enter(x: number, y: number) {
      game.player.setCollisionPosition(x * TILE, y * TILE)
      game.advance(FRAME)
    },
  }
}

describe('TESS-427: a Trigger event', () => {
  it.each([['on_enter'], ['on_interact']])('opens a door with the activation %s', (activation) => {
    const game = setup({ events: [{ ...sends('go'), activation }], objects: [object('door', 4, { listener: { triggerId: 'go', targetStateId: 'open' } })] })
    game.enter(0, activation === 'on_enter' ? 3 : 2)
    game.player.direction = 'down'
    game.tap('k')
    game.advance(FRAME)
    expect([game.sent(), game.state('door')]).toEqual([['go'], 'open'])
  })
})

describe('TESS-427: an event that waits for a trigger', () => {
  it('runs after a switch has changed, together with a door', () => {
    const game = setup({
      events: [{ ...sends('done'), ...waitsFor('switched') }],
      objects: [
        object('switch', 0, { listener: { triggerId: 'hit', targetStateId: 'open' }, emitter: { triggerId: 'switched', condition: 'on_state_change' } }),
        object('door', 4, { listener: { triggerId: 'switched', targetStateId: 'open' } }),
      ],
    })
    game.fire('hit')
    expect([game.sent(), game.state('door')]).toEqual([['hit', 'switched', 'done'], 'open'])
  })

  it('runs once after the last enemy of a group is defeated', () => {
    const boss = (x: number, y: number): PlacedEnemy => ({ ...enemy('boss', x, y), triggerId: 'won' })
    const game = setup({ enemies: [boss(2, 1), boss(2, 0)], events: [{ type: 'checkpoint', ...waitsFor('won'), ...CHECKPOINT, oneTime: true }] })
    game.strike()
    expect([game.sent(), game.checkpoint()]).toEqual([[], null])
    game.enter(1, 0)
    game.strike()
    expect([game.sent(), game.checkpoint()]).toEqual([['won'], { x: 0, y: 3 * TILE }])
  })

  it('does not run when the player enters or uses it', () => {
    const game = setup({ events: [{ ...sends('done'), ...waitsFor('go') }] })
    game.enter(0, 2)
    game.player.direction = 'down'
    game.tap('k')
    game.advance(FRAME)
    game.enter(0, 3)
    expect(game.sent()).toEqual([])
  })

  it('runs for every signal, but only once as a one-time event', () => {
    const game = setup({ events: [{ ...sends('each'), ...waitsFor('go') }, { ...sends('once'), ...waitsFor('go'), oneTime: true }] })
    game.fire('go', 'other', 'go')
    expect(game.sent()).toEqual(['go', 'each', 'once', 'other', 'go', 'each'])
  })

  it('waits for all of its triggers, and a repeated one does not count', () => {
    const game = setup({ events: [{ ...sends('done'), ...waitsFor('a', 'b') }] })
    game.fire('a', 'a')
    expect(game.sent()).not.toContain('done')
    game.fire('b')
    expect(game.sent().filter((id) => id === 'done')).toHaveLength(1)
    game.fire('b')
    expect(game.sent().filter((id) => id === 'done')).toHaveLength(1)
  })

  it('forgets what it has received when it is reset', () => {
    const game = setup({ events: [{ ...sends('done'), ...waitsFor('a', 'b'), oneTime: true, resetBehavior: 'on_respawn' }] })
    game.fire('a')
    game.engine['handleGameOver']()
    game.fire('b')
    expect(game.sent()).not.toContain('done')
    game.fire('a')
    expect(game.sent()).toContain('done')
  })

  it('runs once if the same signal reaches it in two ways', () => {
    const relay = (id: string, x: number) => object(id, x, { listener: { triggerId: 'go', targetStateId: 'open' }, emitter: { triggerId: 'both', condition: 'on_state_change' } })
    const game = setup({ objects: [relay('left', 0), relay('right', 1)], events: [{ ...sends('done'), ...waitsFor('both') }] })
    game.fire('go')
    expect(game.sent()).toEqual(['go', 'both', 'done', 'both'])
  })

  it('ends a cycle of events, and one through an object that changes over time', () => {
    const events = setup({ events: [{ ...sends('b'), ...waitsFor('a') }, { ...sends('a'), ...waitsFor('b') }, { ...sends('self'), ...waitsFor('self') }] })
    events.fire('a', 'self')
    expect(events.sent()).toEqual(['a', 'b', 'a', 'self', 'self'])

    const withDoor = object('door', 4, {
      listener: { triggerId: 'open' }, emitter: { triggerId: 'opened', condition: 'on_state_change' },
      transitionRules: { opening: { condition: 'on_trigger' }, closing: { condition: 'on_touched' } },
    })
    const stateTransitions = [{ id: 'opening', fromStateId: 'closed', toStateId: 'open' }, { id: 'closing', fromStateId: 'open', toStateId: 'closed' }]
    const objectType = { ...door, config: { ...door.config, stateTransitions } }
    const game = setup({ objectType, objects: [withDoor], events: [{ ...sends('open'), ...waitsFor('opened') }] })
    game.fire('open')
    game.advance(2)
    expect(game.sent()).toEqual(['open', 'opened', 'open'])
  })

  it('receives only the triggers of its own map', async () => {
    const game = setup({ events: [{ ...sends('done'), ...waitsFor('go') }] })
    game.player.setCollisionPosition(4 * TILE, 2 * TILE)
    game.press('d')
    game.advance(FRAME)
    await game.settle()
    game.release('d')
    game.advance(1)
    expect(game.mapId()).toBe(2)
    game.fire('go')
    expect(game.sent()).toEqual(['go'])
  })

  it('needs its item, and is not used up without it', () => {
    const interaction = { type: 'item', itemType: 'small_key', amount: 1, consume: true, triggerId: 'done' }
    const game = setup({ events: [{ interaction, ...waitsFor('go'), oneTime: true }] })
    game.fire('go')
    game.engine['playerState'].addSmallKey(1)
    game.fire('go', 'go')
    expect(game.sent()).toEqual(['go', 'go', 'done', 'go'])
  })

  it('can be a warp', async () => {
    const game = setup({ events: [{ type: 'warp', ...waitsFor('go'), destination: { mapId: 2, x: 3, y: 2 } }] })
    game.fire('go', 'go')
    game.advance(FRAME)
    await game.settle()
    game.advance(0.5)
    expect([game.mapId(), game.player.tileX, game.player.tileY]).toEqual([2, 3, 2])
  })

  it('does not warp a player who respawned on another map meanwhile', async () => {
    const game = setup({ events: [{ type: 'warp', ...waitsFor('go'), destination: { mapId: 2, x: 3, y: 2 } }] })
    const other = await game.engine['mapLoader'].loadMap(2, true)
    game.fire('go')
    game.engine['enterMap'](other!, { x: 0, y: 0 }, [])
    await game.settle()
    game.advance(0.5)
    expect([game.mapId(), game.player.tileX]).toEqual([2, 0])
  })
})
