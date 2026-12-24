import { describe, expect, it } from 'vitest'
import { makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { MapObject, ObjectStateTransitionCondition, ObjectType } from '../../../model/types'
import { ObjectTriggers } from '../objectTriggers'

const plain = makeObjectType('plain', 'plain', 0)
const door: ObjectType = {
  ...makeObjectType('door', 'door', 0),
  config: {
    ...plain.config,
    isStateful: true,
    stateDefs: ['closed', 'half', 'open'].map((id) => ({ id, name: id, sprite: { tileIndex: 0 }, collision: 'solid' })),
    stateTransitions: [{ id: '1', fromStateId: 'closed', toStateId: 'half' }, { id: '2', fromStateId: 'half', toStateId: 'open' }],
  },
}
const TYPES = new Map([['plain', plain], ['door', door]])

function object(id: string, type: string, properties: Record<string, unknown> = {}): MapObject {
  const base = makeObject(id, type, 0, 0)
  return { ...base, properties: { ...base.properties, ...properties } }
}

const rules = (condition: ObjectStateTransitionCondition, needsKey = false) => {
  const rule = { condition, requirement: needsKey ? { item: 'small_key', consume: true } : undefined }
  return { transitionRules: { 1: rule, 2: rule } }
}
const emitter = (triggerId: string, condition = 'on_state_change') => ({ emitter: { triggerId, condition } })

/** The log has all effects in their order, with the states of all objects after each change. */
function setup(objects: MapObject[], hasKey = false) {
  const log: string[] = []
  const triggers: ObjectTriggers = new ObjectTriggers(TYPES, {
    useItem: () => hasKey,
    onObjectsChanged: () => { log.push(objects.map(({ properties }) => properties.currentState ?? '-').join()) },
    onAppear: ({ id }) => { log.push(`appear ${id}`) },
    send: (triggerId, chain) => { log.push(`send ${triggerId}`); triggers.receive(triggerId, objects, chain) },
  })
  return { log, triggers, receive: (id: string) => triggers.receive(id, objects) }
}

describe('receive', () => {
  it('lets all listeners follow their transitions, step by step', () => {
    const { log, receive, triggers } = setup([
      object('a', 'door', { listener: { triggerId: 'go' }, ...rules('on_trigger'), ...emitter('done') }), object('b', 'door', { listener: { triggerId: 'done', targetStateId: 'open' } }),
    ])
    receive('go')
    expect(log.splice(0)).toEqual(['half,-'])
    triggers.update(0.15)
    expect(log).toEqual(['open,-', 'send done', 'open,open'])
  })

  it('ends when objects trigger each other', () => {
    const link = (hears: string, sends: string) => ({ listener: { triggerId: hears, targetStateId: 'open' }, ...emitter(sends) })
    const { log, receive } = setup([object('a', 'door', link('ping', 'pong')), object('b', 'door', link('pong', 'ping'))])
    receive('ping')
    expect(log).toEqual(['open,-', 'send pong', 'open,open', 'send ping'])
  })

  it('changes nothing without the item, with an unknown trigger or in the target state', () => {
    const { log, receive } = setup([
      object('a', 'door', { listener: { triggerId: 'go' }, ...rules('on_trigger', true) }),
      object('b', 'door', { listener: { triggerId: 'go', targetStateId: 'closed' }, ...emitter('done') }),
    ])
    receive('go')
    receive('other')
    receive('')
    expect(log).toEqual([])
  })

  it('shows older objects before the collision changes', () => {
    const old = object('a', 'plain', { respondsToTriggerId: 'go', visible: false })
    const { log, receive } = setup([old])
    receive('go')
    receive('go')
    expect(log).toEqual(['appear a', '-', '-'])
    expect(old.properties).toMatchObject({ visible: true, solidOverride: false })
  })
})

describe('touch and push', () => {
  it('change the state first, and send nothing without the required item', () => {
    for (const [hasKey, expected] of [[true, ['half', 'send go']], [false, []]] as const) {
      const touched = object('a', 'door', { ...rules('on_touched', true), ...emitter('go', 'on_touched') })
      const byTouch = setup([touched], hasKey)
      byTouch.triggers.touch(touched)
      expect(byTouch.log).toEqual(expected)

      const pushed = object('a', 'door', { ...rules('on_pushed', true), firesTriggerId: 'go' })
      const byPush = setup([pushed], hasKey)
      byPush.triggers.push(pushed)
      expect(byPush.log).toEqual(expected)
    }
  })

  it('send only the trigger of an object without states', () => {
    const crate = object('a', 'plain', emitter('go', 'on_pushed'))
    const { log, triggers } = setup([crate])
    triggers.touch(crate)
    triggers.push(crate)
    expect(log).toEqual(['send go'])
  })
})

it('reset stops transitions and sends nothing', () => {
  const objects = [
    object('a', 'door', { listener: { triggerId: 'go' }, ...rules('on_trigger'), ...emitter('done'), resetBehavior: 'on_respawn' }),
    object('b', 'door', { currentState: 'open', initialStateId: 'half', resetBehavior: 'on_respawn' }),
    object('c', 'door', { currentState: 'open', resetBehavior: 'on_room_exit' }),
  ]
  const { log, receive, triggers } = setup(objects)
  receive('go')
  triggers.reset(objects, 'on_respawn')
  triggers.update(1)
  expect(log).toEqual(['half,open,open', 'closed,half,open'])
})
