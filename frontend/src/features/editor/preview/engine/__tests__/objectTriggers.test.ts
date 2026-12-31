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
  return { transitionRule: rule }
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

  it('shows an object without states before the collision changes', () => {
    const gate = object('a', 'plain', { listener: { triggerId: 'go' }, visible: false })
    const { log, receive } = setup([gate])
    receive('go')
    receive('go')
    expect(log).toEqual(['appear a', '-', '-'])
    expect(gate.properties).toMatchObject({ visible: true, solidOverride: false })
  })
})

describe('TESS-419: a listener for several triggers', () => {
  const waits = (first: string, ...others: string[]) => ({ triggerId: first, furtherTriggerIds: others })

  it('reacts once to the last missing one, and then needs all of them again', () => {
    const { log, receive } = setup([object('a', 'plain', { listener: waits('a', 'b', 'c') })])
    for (const id of ['b', 'a', 'b', 'other']) receive(id)
    expect(log).toEqual([])
    receive('c')
    expect(log.splice(0)).toHaveLength(1)
    for (const id of ['c', 'b']) receive(id)
    expect(log).toEqual([])
    receive('a')
    expect(log).toHaveLength(1)
  })

  it('collects them apart from other listeners', () => {
    const [both, late] = [object('a', 'door', { listener: { ...waits('a', 'b'), targetStateId: 'open' } }), object('b', 'door', { listener: { ...waits('b', 'c'), targetStateId: 'open' } })]
    const { receive } = setup([both, late])
    const states = () => [both, late].map(({ properties }) => properties.currentState ?? 'closed')
    receive('a')
    receive('b')
    expect(states()).toEqual(['open', 'closed'])
    receive('c')
    expect(states()).toEqual(['open', 'open'])
  })

  it('forgets them after a reset, but not when only a transition is stopped', () => {
    const door = object('a', 'door', { listener: { ...waits('a', 'b'), targetStateId: 'open' } })
    const { receive, triggers } = setup([door])
    receive('a')
    triggers.reset(door)
    receive('b')
    expect(door.properties.currentState ?? null).toBeNull()
    triggers.cancel(door)
    receive('a')
    expect(door.properties.currentState).toBe('open')
  })

  it('uses up the set without the required item, like a single trigger', () => {
    const door = object('a', 'door', { listener: waits('a', 'b'), ...rules('on_trigger', true) })
    const { log, receive } = setup([door])
    for (const id of ['a', 'b', 'b']) receive(id)
    expect(log).toEqual([])
  })

  it('ends when objects trigger each other', () => {
    const link = (sends: string) => ({ listener: { ...waits('ping', 'pong'), targetStateId: 'open' }, ...emitter(sends) })
    const { log, receive } = setup([object('a', 'door', link('ping')), object('b', 'door', link('pong'))])
    receive('ping')
    receive('pong')
    expect(log.filter((entry) => entry.startsWith('send'))).toHaveLength(2)
  })
})

describe('TESS-419: an object that spawns', () => {
  it('appears once and keeps its state, its collision and its loot', () => {
    const chest = object('a', 'door', { listener: { triggerId: 'go', spawns: true }, visible: false, ...rules('on_trigger'), ...emitter('done') })
    const { log, receive } = setup([chest])
    const before = structuredClone(chest.properties)
    receive('go')
    receive('go')
    expect(log).toEqual(['appear a'])
    expect(chest.properties).toEqual({ ...before, visible: true })
  })
})

describe('touch and push', () => {
  it('change the state first, and send nothing without the required item', () => {
    for (const [hasKey, expected] of [[true, ['half', 'send go']], [false, []]] as const) {
      const touched = object('a', 'door', { ...rules('on_touched', true), ...emitter('go', 'on_touched') })
      const byTouch = setup([touched], hasKey)
      byTouch.triggers.touch(touched)
      expect(byTouch.log).toEqual(expected)

      const pushed = object('a', 'door', { ...rules('on_pushed', true), ...emitter('go', 'on_pushed') })
      const byPush = setup([pushed], hasKey)
      byPush.triggers.push(pushed)
      expect(byPush.log).toEqual(expected)
    }
  })

  it('TESS-559: send the trigger of an interaction only with the type "trigger"', () => {
    const crate = (type: string) => object('a', 'plain', { interaction: { type, triggerId: 'go' } as never })
    const logOf = (pushed: MapObject) => {
      const { log, triggers } = setup([pushed])
      triggers.push(pushed)
      return log.filter((entry) => entry === 'send go')
    }
    expect([logOf(crate('trigger')), logOf(crate('collect')), logOf(crate('talk'))]).toEqual([['send go'], [], []])
  })

  it('send only the trigger of an object without states', () => {
    const crate = object('a', 'plain', emitter('go', 'on_pushed'))
    const { log, triggers } = setup([crate])
    triggers.touch(crate)
    triggers.push(crate)
    expect(log).toEqual(['send go'])
  })
})
