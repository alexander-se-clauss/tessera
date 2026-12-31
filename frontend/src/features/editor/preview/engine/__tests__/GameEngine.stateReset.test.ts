// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeObject, makeObjectType, withRules } from '../../../__tests__/harness/fixtures'
import type { MapObject, ObjectInstanceProperties, ObjectType } from '../../../model/types'
import { createEngine, groupMap } from './harness/createEngine'

const plain = makeObjectType('door', 'door', 0)
const door: ObjectType = {
  ...plain,
  config: {
    ...plain.config,
    isStateful: true,
    stateDefs: [
      { id: 'closed', name: 'Closed', sprite: { tileIndex: 0 }, collision: 'solid' },
      { id: 'half', name: 'Half', sprite: { tileIndex: 0 }, collision: 'solid' },
      { id: 'open', name: 'Open', sprite: { tileIndex: 0 }, collision: 'passable', absent: true },
    ],
    stateTransitions: withRules([
      { id: '1', fromStateId: 'closed', toStateId: 'half', condition: 'on_trigger' },
      { id: '2', fromStateId: 'half', toStateId: 'open', condition: 'on_trigger' },
      { id: '3', fromStateId: 'open', toStateId: 'closed', condition: 'on_trigger' },
    ]),
  },
}
const hazard: ObjectType = { ...makeObjectType('spikes', 'spikes', 0), category: 'hazard' }

type Reset = ObjectInstanceProperties['resetBehavior']

/** Two maps side by side. The door is at 2,0 in the first one, where the player starts at the right border. */
function setup(resetBehavior: Reset, properties: Partial<ObjectInstanceProperties> = {}, others: MapObject[] = []) {
  const object = makeObject('door', 'door', 2, 0)
  const all = { ...object.properties, listener: { triggerId: 'go' }, emitter: { triggerId: 'changed', condition: 'on_state_change' as const }, resetBehavior, ...properties }
  const maps = [groupMap(1, 0, 0, { objects: [{ ...object, properties: all }, ...others] }), groupMap(2, 1, 0)]
  const game = createEngine({ map: maps[0], maps, objectTypes: [door, hazard], spawn: { x: 4, y: 3 } })
  const spy = vi.spyOn(game.engine as unknown as { fireTrigger: (id?: string | null) => void }, 'fireTrigger')
  const live = game.find('door')
  return {
    ...game,
    fire: () => game.engine['fireTrigger']('go'),
    fired: () => spy.mock.calls.flatMap(([id]) => id ?? []),
    state: () => live.properties.currentState,
    die: () => { game.state.takeDamage(99); game.engine['handleGameOver']() },
    async leave() {
      game.press('d')
      game.advance(0.02)
      await game.settle()
      game.release('d')
      for (let step = 0; step < 200 && game.mapId() === 1; step += 1) game.advance(0.02)
      expect(game.mapId()).toBe(2)
    },
  }
}

describe('TESS-219: reset behavior', () => {
  it.each<[Reset, string]>([['never', 'open'], [undefined, 'open'], ['on_room_exit', 'closed'], ['on_respawn', 'open']])('%s after leaving the room', async (reset, expected) => {
    const { advance, fire, leave, state } = setup(reset)
    fire()
    advance(1)
    expect(state()).toBe('open')
    await leave()
    expect(state()).toBe(expected)
  })

  it.each<[Reset, string]>([['never', 'open'], ['on_room_exit', 'open'], ['on_respawn', 'closed']])('%s after a respawn', (reset, expected) => {
    const { advance, die, engine, fire, fired, state } = setup(reset)
    fire()
    advance(1)
    die()
    expect(state()).toBe(expected)
    expect(engine['objectCollision'].isSolid(2, 0)).toBe(expected === 'closed')
    expect(fired()).toEqual(['go', 'changed'])
  })

  it('also resets the objects of other rooms after a respawn', async () => {
    const { advance, die, fire, leave, state } = setup('on_respawn')
    fire()
    advance(1)
    await leave()
    die()
    expect(state()).toBe('closed')
  })

  it.each<[string, Partial<ObjectInstanceProperties>]>([
    ['initial state', { initialStateId: 'open' }],
  ])('goes back to the %s, which can be absent', (_name, properties) => {
    const { advance, die, fire, state } = setup('on_respawn', properties)
    fire()
    advance(1)
    expect(state()).toBe('half')
    die()
    expect(state()).toBe('open')
  })

  it('TESS-543: goes back to the initial state after leaving the room', async () => {
    const { advance, fire, leave, state } = setup('on_room_exit', { initialStateId: 'open' })
    fire()
    advance(1)
    expect(state()).toBe('half')
    await leave()
    expect(state()).toBe('open')
  })

  it('ends a run without a trigger', () => {
    const { advance, die, fire, fired, state } = setup('on_respawn')
    fire()
    expect(state()).toBe('half')
    die()
    advance(1)
    expect(state()).toBe('closed')
    expect(fired()).toEqual(['go'])
  })
})
