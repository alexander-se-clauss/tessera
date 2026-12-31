// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeEvent, makeObject, makeObjectType, withRules } from '../../../__tests__/harness/fixtures'
import type { MapObject, ObjectInstanceProperties, ObjectType } from '../../../model/types'
import { groupMap } from './harness/buildEngine'
import { startScenario } from './harness/scenario'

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

const spikes = (x: number): MapObject => {
  const object = makeObject('spikes', 'spikes', x, 2)
  Object.assign(object.properties, { damageHalfHearts: 99 })
  return object
}

/**
 * Two maps side by side. The door is at 2,0 in the first one, where the player starts at the right border and looks at
 * a lever. One cell above the player there are deadly spikes on both maps.
 */
function setup(resetBehavior: Reset, properties: Partial<ObjectInstanceProperties> = {}) {
  const object = makeObject('door', 'door', 2, 0)
  const all = { ...object.properties, listener: { triggerId: 'go' }, emitter: { triggerId: 'changed', condition: 'on_state_change' as const }, resetBehavior, ...properties }
  const maps = [groupMap(1, 0, 0, { objects: [{ ...object, properties: all }, spikes(4)] }), groupMap(2, 1, 0, { objects: [spikes(0)] })]
  const lever = makeEvent(1, 3, 3, { type: 'trigger', properties: { interaction: { type: 'trigger', triggerId: 'go' } } })
  const game = startScenario({ map: maps[0], maps, events: [lever], objectTypes: [door, hazard], spawn: { x: 4, y: 3, facing: 'left' } })
  return {
    ...game,
    pullLever: () => game.act(),
    /** The door on the first map, wherever the player is. */
    state: () => game.object('door', 1)?.stateId,
    triggers: () => game.events().flatMap((event) => (event.type === 'triggerSent' ? event.triggerId : [])),
    die: () => {
      game.walk('up')
      expect(game.events()).toContainEqual({ type: 'runEnded', outcome: 'death' })
    },
    async leave() {
      await game.cross('right')
      expect(game.observe().mapId).toBe(2)
    },
  }
}

describe('TESS-219: reset behavior', () => {
  it.each<[Reset, string]>([['never', 'open'], [undefined, 'open'], ['on_room_exit', 'closed'], ['on_respawn', 'open']])('%s after leaving the room', async (reset, expected) => {
    const { leave, pullLever, state, wait } = setup(reset)
    pullLever()
    wait(1)
    expect(state()).toBe('open')
    await leave()
    expect(state()).toBe(expected)
  })

  it.each<[Reset, string]>([['never', 'open'], ['on_room_exit', 'open'], ['on_respawn', 'closed']])('%s after a respawn', (reset, expected) => {
    const { die, observe, pullLever, state, triggers, wait } = setup(reset)
    pullLever()
    wait(1)
    die()
    expect(state()).toBe(expected)
    expect(observe().solidCells).toEqual(expected === 'closed' ? ['2,0'] : [])
    expect(triggers()).toEqual(['go', 'changed'])
  })

  it('also resets the objects of other rooms after a respawn', async () => {
    const { die, leave, pullLever, state, wait } = setup('on_respawn')
    pullLever()
    wait(1)
    await leave()
    die()
    expect(state()).toBe('closed')
  })

  it.each<[string, Partial<ObjectInstanceProperties>]>([
    ['initial state', { initialStateId: 'open' }],
  ])('goes back to the %s, which can be absent', (_name, properties) => {
    const { die, object, pullLever, state, wait } = setup('on_respawn', properties)
    pullLever()
    wait(1)
    expect(state()).toBe('half')
    die()
    expect(object('door')).toMatchObject({ stateId: 'open', isPresent: false })
  })

  it('TESS-543: goes back to the initial state after leaving the room', async () => {
    const { leave, pullLever, state, wait } = setup('on_room_exit', { initialStateId: 'open' })
    pullLever()
    wait(1)
    expect(state()).toBe('half')
    await leave()
    expect(state()).toBe('open')
  })

  it('ends a run without a trigger', () => {
    const { die, events, pullLever, state, triggers, wait } = setup('on_respawn')
    pullLever()
    expect(state()).toBe('half')
    // The way to the spikes takes less time than the next step of the door.
    die()
    wait(1)
    expect(state()).toBe('closed')
    expect(triggers()).toEqual(['go'])
    expect(events().map(({ type }) => type)).toEqual(['triggerSent', 'runEnded', 'objectsReset'])
  })
})
