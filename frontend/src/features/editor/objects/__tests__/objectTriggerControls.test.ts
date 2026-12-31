// @vitest-environment happy-dom
import { readPlacementHelp } from '../../__tests__/harness/placementHelp'
import { describe, expect, it } from 'vitest'
import { makeEvent } from '../../__tests__/harness/fixtures'
import type { ObjectStateDef } from '../../model/types'
import { makeEmitter, renderObjectInspector } from './objectInspectorHarness'

const EMITS = 'Sends trigger'
const LISTENS = 'Listens to trigger'
const NO_TRANSITION = 'No transition starts "On trigger". Set one above, or choose another reaction.'
const CLOSED: ObjectStateDef = { id: 'closed', name: 'Closed', sprite: { tileIndex: 0 }, collision: 'solid' }
const OPEN: ObjectStateDef = { id: 'open', name: 'Open', sprite: { tileIndex: 1 }, collision: 'passable' }
const STATEFUL = { isStateful: true, stateDefs: [CLOSED, OPEN] }

describe('emitting a trigger', () => {
  it('is off at first', async () => {
    const inspector = await renderObjectInspector()
    expect(inspector.isSwitchedOn(EMITS)).toBe(false)
    expect(inspector.fields(EMITS)).toEqual([])
    expect(inspector.onUpdate).not.toHaveBeenCalled()
  })

  it('adds an emitter and keeps the other properties', async () => {
    const inspector = await renderObjectInspector({ properties: { interaction: { type: 'talk' }, solidOverride: true } })
    await inspector.toggle(EMITS)
    expect(inspector.updated()).toEqual({
      objectTypeId: '100',
      currentState: null,
      visible: null,
      movement: null,
      interaction: { type: 'talk' },
      solidOverride: true,
      resetBehavior: 'never',
      emitter: { triggerId: 'trigger_1', condition: 'on_touched' },
    })
    expect(inspector.onUpdate).toHaveBeenCalledTimes(1)
    expect(inspector.value(EMITS, 'Trigger ID')).toBe('trigger_1')
  })

  it('offers no push condition for an object that does not move', async () => {
    const inspector = await renderObjectInspector()
    await inspector.toggle(EMITS)
    expect(await inspector.options(EMITS, 'Condition')).toEqual(['On touched', 'On interact'])
  })

  it.each(['push_once', 'push_infinite'] as const)('starts with the push condition for the movement %s', async (pattern) => {
    const inspector = await renderObjectInspector({ properties: { movement: { pattern } } })
    await inspector.toggle(EMITS)
    expect(inspector.updated().emitter).toEqual({ triggerId: 'trigger_1', condition: 'on_pushed' })
    expect(await inspector.options(EMITS, 'Condition')).toEqual(['On pushed', 'On touched', 'On interact'])
  })

  it.each(['patrol', 'bounce'] as const)('offers no push condition for the saved movement %s', async (pattern) => {
    const inspector = await renderObjectInspector({ properties: { movement: { pattern } } })
    await inspector.toggle(EMITS)
    expect(inspector.updated().emitter?.condition).toBe('on_touched')
  })

  it.each([
    ['push_once', 'Fixed'], ['push_infinite', 'Fixed'],
  ] as const)('TESS-157: replaces the push condition when the movement changes from %s to %s', async (pattern, next) => {
    const inspector = await renderObjectInspector({
      properties: { movement: { pattern }, emitter: { triggerId: 'a', condition: 'on_pushed' } },
    })
    await inspector.choose('Movement', 'Pattern', next)
    expect(inspector.updated().emitter).toEqual({ triggerId: 'a', condition: 'on_touched' })
    expect(await inspector.options(EMITS, 'Condition')).toEqual(['On touched', 'On interact'])
  })

  it.each([
    ['push_once', 'Push infinite', 'on_pushed'],
    ['push_infinite', 'Push once', 'on_pushed'],
    ['push_once', 'Fixed', 'on_interact'],
    ['push_once', 'Fixed', 'on_state_change'],
  ] as const)('keeps the condition when the movement changes from %s to %s with %s', async (pattern, next, condition) => {
    const inspector = await renderObjectInspector({ properties: { movement: { pattern }, emitter: { triggerId: 'a', condition } } })
    await inspector.choose('Movement', 'Pattern', next)
    expect(inspector.updated().emitter).toEqual({ triggerId: 'a', condition })
  })

  it('changes the condition and the ID', async () => {
    const inspector = await renderObjectInspector({ properties: { emitter: { triggerId: 'a', condition: 'on_touched' } } })
    await inspector.choose(EMITS, 'Condition', 'On interact')
    expect(inspector.updated().emitter).toEqual({ triggerId: 'a', condition: 'on_interact' })
    await inspector.type(EMITS, 'Trigger ID', ' ')
    expect(inspector.updated().emitter).toEqual({ triggerId: ' ', condition: 'on_interact' })
    await inspector.type(EMITS, 'Trigger ID', '')
    expect(inspector.updated().emitter).toEqual({ triggerId: '', condition: 'on_interact' })
  })

  it('TESS-276: sends on every state change for an object with states', async () => {
    const inspector = await renderObjectInspector({ config: STATEFUL, properties: { movement: { pattern: 'push_once' } } })
    await inspector.toggle(EMITS)
    expect(inspector.updated().emitter).toEqual({ triggerId: 'trigger_1', condition: 'on_state_change' })
    expect(inspector.fields(EMITS)).toEqual(['Trigger ID'])
    expect(await readPlacementHelp('sending triggers')).toBe('Sent each time the state changes.')
  })

  it.each([
    ['with states', { config: STATEFUL }, 'on_interact', ['On interact', 'On state change'], 'On state change', 'on_state_change'],
    ['without states', {}, 'on_state_change', ['On state change', 'On touched', 'On interact'], 'On touched', 'on_touched'],
  ] as const)('TESS-276: keeps a saved condition that is no longer offered, for an object %s', async (_name, options, condition, shown, next, saved) => {
    const inspector = await renderObjectInspector({ ...options, properties: { emitter: { triggerId: 'a', condition } } })
    await inspector.type(EMITS, 'Trigger ID', 'b')
    expect(inspector.updated().emitter).toEqual({ triggerId: 'b', condition })
    expect(await inspector.options(EMITS, 'Condition')).toEqual(shown)
    await inspector.choose(EMITS, 'Condition', next)
    expect(inspector.updated().emitter).toEqual({ triggerId: 'b', condition: saved })
  })

  it.each([
    ['with states', { config: STATEFUL }, ['On state change', 'On loot collected'], 'on_state_change'],
    ['without states', {}, ['On touched', 'On interact', 'On loot collected'], 'on_touched'],
  ] as const)('TESS-464: can send when the loot is collected, for an object %s', async (_name, options, shown, replaced) => {
    const inspector = await renderObjectInspector({ ...options, properties: { interaction: { type: 'collect', lootType: 'rupee' } } })
    await inspector.toggle(EMITS)
    expect(await inspector.options(EMITS, 'Condition')).toEqual(shown)
    await inspector.choose(EMITS, 'Condition', 'On loot collected')
    expect(inspector.updated().emitter).toEqual({ triggerId: 'trigger_1', condition: 'on_collected' })
    await inspector.choose('Interaction', 'Type', 'Talk')
    expect(inspector.updated().emitter).toEqual({ triggerId: 'trigger_1', condition: replaced })
  })

  it('replaces the push condition with the state change for an object with states', async () => {
    const inspector = await renderObjectInspector({
      config: STATEFUL, properties: { movement: { pattern: 'push_once' }, emitter: { triggerId: 'a', condition: 'on_pushed' } },
    })
    await inspector.choose('Movement', 'Pattern', 'Fixed')
    expect(inspector.updated().emitter).toEqual({ triggerId: 'a', condition: 'on_state_change' })
  })

  it('numbers the ID by the count of emitters', async () => {
    const inspector = await renderObjectInspector({ others: [makeEmitter('a', 'lever'), makeEmitter('b', 'plate')] })
    await inspector.toggle(EMITS)
    expect(inspector.updated().emitter?.triggerId).toBe('trigger_3')
    expect(inspector.hasText('Trigger ID already in use on this map')).toBe(false)
  })

  it('TESS-156: generates an unused ID, and warns when a used one is entered', async () => {
    const inspector = await renderObjectInspector({ others: [makeEmitter('a', 'trigger_2')] })
    await inspector.toggle(EMITS)
    expect(inspector.updated().emitter?.triggerId).toBe('trigger_3')
    expect(inspector.hasText('Trigger ID already in use on this map')).toBe(false)
    await inspector.type(EMITS, 'Trigger ID', 'trigger_2')
    expect(inspector.hasText('Trigger ID already in use on this map')).toBe(true)
    await inspector.type(EMITS, 'Trigger ID', 'trigger_20')
    expect(inspector.hasText('Trigger ID already in use on this map')).toBe(false)
  })

  it('TESS-27: shows the message about a used ID and marks the field as wrong', async () => {
    const inspector = await renderObjectInspector({
      properties: { emitter: { triggerId: 'a', condition: 'on_touched' } },
      others: [makeEmitter('other', 'a')],
    })
    const message = [...inspector.section(EMITS).querySelectorAll('p')].find((element) => element.textContent === 'Trigger ID already in use on this map')!
    // The theme gives both the color for errors.
    expect(message.classList).toContain('Mui-error')
    expect(inspector.section(EMITS).querySelector('input[type=text]')!.getAttribute('aria-invalid')).toBe('true')
  })

  it('removes the emitter when switched off', async () => {
    const inspector = await renderObjectInspector({ properties: { emitter: { triggerId: 'a', condition: 'on_touched' }, solidOverride: false } })
    expect(inspector.isSwitchedOn(EMITS)).toBe(true)
    await inspector.toggle(EMITS)
    expect(inspector.updated()).not.toHaveProperty('emitter')
    expect(inspector.updated().solidOverride).toBe(false)
    expect(inspector.fields(EMITS)).toEqual([])
  })
})

describe('listening for a trigger', () => {
  it('TESS-419: lets an object without states spawn, which is its only reaction', async () => {
    const inspector = await renderObjectInspector({ others: [makeEmitter('a', 'lever')] })
    await inspector.toggle(LISTENS)
    expect(inspector.updated().listener).toEqual({ triggerId: 'lever', spawns: true })
    expect(await inspector.options(LISTENS, 'Reaction')).toEqual(['Spawn'])
    expect(await readPlacementHelp('spawn')).toBe('The object is not in the game before that.')
    expect(inspector.hasText(NO_TRANSITION)).toBe(false)
  })

  it('TESS-419: keeps the effect of an older listener without states until it is changed', async () => {
    const inspector = await renderObjectInspector({ properties: { listener: { triggerId: 'a', targetStateId: 'gone' } }, others: [makeEmitter('a', 'a')] })
    await inspector.toggle(EMITS)
    expect(inspector.updated().listener).toEqual({ triggerId: 'a', targetStateId: 'gone' })
    expect(await inspector.options(LISTENS, 'Reaction')).toEqual(['Become passable', 'Spawn'])
    await inspector.choose(LISTENS, 'Reaction', 'Spawn')
    expect(inspector.updated().listener).toEqual({ triggerId: 'a', spawns: true })
  })

  it('TESS-419: waits for several triggers, but at least for one', async () => {
    const inspector = await renderObjectInspector({ config: STATEFUL, properties: { listener: { triggerId: 'b' } }, others: ['a', 'b', 'c'].map((id) => makeEmitter(id, id)) })
    const WAITS = 'Waits for all of them, in any order.'
    expect(inspector.hasText(WAITS)).toBe(false)
    await inspector.choose(LISTENS, 'Trigger IDs', 'a')
    await inspector.choose(LISTENS, 'Trigger IDs', 'c')
    expect(inspector.updated().listener).toEqual({ triggerId: 'b', furtherTriggerIds: ['a', 'c'] })
    expect(inspector.hasText(WAITS)).toBe(true)
    await inspector.choose(LISTENS, 'Trigger IDs', 'b')
    expect(inspector.updated().listener).toEqual({ triggerId: 'a', furtherTriggerIds: ['c'] })
    await inspector.choose(LISTENS, 'Trigger IDs', 'a')
    expect(inspector.updated().listener).toStrictEqual({ triggerId: 'c' })
    const changes = inspector.onUpdate.mock.calls.length
    await inspector.choose(LISTENS, 'Trigger IDs', 'c')
    expect(inspector.onUpdate).toHaveBeenCalledTimes(changes)
  })

  it('TESS-419: names the missing ones of several triggers', async () => {
    const inspector = await renderObjectInspector({ properties: { listener: { triggerId: 'a', furtherTriggerIds: ['gone', 'lost'], spawns: true } }, others: [makeEmitter('a', 'a')] })
    expect(inspector.hasText('No longer exists: gone, lost')).toBe(true)
    await inspector.choose(LISTENS, 'Trigger IDs', 'gone')
    expect(inspector.updated().listener).toEqual({ triggerId: 'a', furtherTriggerIds: ['lost'], spawns: true })
  })

  it('TESS-419: offers to spawn beside the reactions of the states', async () => {
    const inspector = await renderObjectInspector({ config: STATEFUL, properties: { listener: { triggerId: 'a', targetStateId: 'open' } }, others: [makeEmitter('a', 'a')] })
    expect(await inspector.options(LISTENS, 'Reaction')).toEqual(['Follow the transitions', 'Change to Closed', 'Change to Open', 'Spawn'])
    await inspector.choose(LISTENS, 'Reaction', 'Spawn')
    expect(inspector.updated().listener).toEqual({ triggerId: 'a', spawns: true })
    await inspector.choose(LISTENS, 'Reaction', 'Change to Open')
    expect(inspector.updated().listener).toEqual({ triggerId: 'a', targetStateId: 'open' })
  })

  it('starts with the first emitter of the map and the transitions of the tile', async () => {
    const inspector = await renderObjectInspector({ config: STATEFUL, others: [makeEmitter('a', 'lever'), makeEmitter('b', 'plate')] })
    expect(inspector.isSwitchedOn(LISTENS)).toBe(false)
    await inspector.toggle(LISTENS)
    expect(inspector.updated()).toEqual({
      objectTypeId: '100',
      currentState: 'closed',
      visible: null,
      movement: null,
      interaction: null,
      solidOverride: null,
      initialStateId: 'closed',
      resetBehavior: 'never',
      listener: { triggerId: 'lever', targetStateId: undefined },
    })
    expect(inspector.hasText(NO_TRANSITION)).toBe(true)
    expect(await inspector.options(LISTENS, 'Trigger IDs')).toEqual(['lever', 'plate'])
  })

  it('changes the trigger and the target state', async () => {
    const inspector = await renderObjectInspector({
      config: STATEFUL,
      properties: { listener: { triggerId: 'lever', targetStateId: 'closed' } },
      others: [makeEmitter('a', 'lever'), makeEmitter('b', 'plate')],
    })
    await inspector.choose(LISTENS, 'Trigger IDs', 'plate')
    await inspector.choose(LISTENS, 'Trigger IDs', 'lever')
    expect(inspector.updated().listener).toEqual({ triggerId: 'plate', targetStateId: 'closed' })
    await inspector.choose(LISTENS, 'Reaction', 'Change to Open')
    expect(inspector.updated().listener).toEqual({ triggerId: 'plate', targetStateId: 'open' })
  })

  it('does not offer the trigger of the object itself or an empty ID', async () => {
    const inspector = await renderObjectInspector({
      config: STATEFUL,
      properties: { emitter: { triggerId: 'own', condition: 'on_touched' } },
      others: [makeEmitter('a', ''), makeEmitter('b', 'plate')],
    })
    await inspector.toggle(LISTENS)
    expect(await inspector.options(LISTENS, 'Trigger IDs')).toEqual(['plate'])
  })

  it('has a disabled trigger field when the map has no emitter', async () => {
    const inspector = await renderObjectInspector({ config: STATEFUL })
    await inspector.toggle(LISTENS)
    expect(inspector.updated().listener).toEqual({ triggerId: '', targetStateId: undefined })
    expect(inspector.isDisabled(LISTENS, 'Trigger IDs')).toBe(true)
    expect(inspector.hasText('Trigger no longer exists')).toBe(false)
    await inspector.choose(LISTENS, 'Reaction', 'Change to Open')
    expect(inspector.updated().listener).toEqual({ triggerId: '', targetStateId: 'open' })
  })

  it.each([
    ['without other emitters', [], ['gone']],
    ['with other emitters', [makeEmitter('a', 'lever')], ['gone', 'lever']],
  ])('warns about a trigger that no longer exists, %s', async (_name, others, options) => {
    const inspector = await renderObjectInspector({ config: STATEFUL, properties: { listener: { triggerId: 'gone' } }, others })
    expect(inspector.hasText('Trigger no longer exists')).toBe(true)
    expect(inspector.isDisabled(LISTENS, 'Trigger IDs')).toBe(false)
    expect(inspector.value(LISTENS, 'Trigger IDs')).toBe('gone')
    expect(await inspector.options(LISTENS, 'Trigger IDs')).toEqual(options)
  })

  it('TESS-159: offers the triggers of events, each ID once', async () => {
    const trigger = (id: number, triggerId: string) => makeEvent(id, 0, 0, { type: 'trigger', properties: { interaction: { type: 'trigger', triggerId } } })
    const inspector = await renderObjectInspector({
      config: STATEFUL,
      properties: { listener: { triggerId: 'gate' } },
      others: [makeEmitter('a', 'lever')],
      events: [trigger(1, 'gate'), trigger(2, 'lever'), trigger(3, 'gate')],
    })
    expect(inspector.hasText('Trigger no longer exists')).toBe(false)
    expect(await inspector.options(LISTENS, 'Trigger IDs')).toEqual(['lever', 'gate'])
  })

  it('follows the transitions without a target state', async () => {
    const stateTransitions = [{ id: 't', fromStateId: 'closed', toStateId: 'open' }]
    const properties = { transitionRule: { condition: 'on_trigger' as const } }
    const inspector = await renderObjectInspector({ config: { ...STATEFUL, stateTransitions }, properties, others: [makeEmitter('a', 'lever')] })
    await inspector.toggle(LISTENS)
    expect(inspector.updated().listener).toEqual({ triggerId: 'lever', targetStateId: undefined })
    expect(inspector.hasText(NO_TRANSITION)).toBe(false)
    await inspector.choose(LISTENS, 'Reaction', 'Change to Open')
    expect(inspector.updated().listener).toEqual({ triggerId: 'lever', targetStateId: 'open' })
    await inspector.choose(LISTENS, 'Reaction', 'Follow the transitions')
    expect(inspector.updated().listener?.targetStateId).toBeUndefined()
  })

  it('removes the listener when switched off and keeps the emitter', async () => {
    const emitter = { triggerId: 'own', condition: 'on_interact' as const }
    const inspector = await renderObjectInspector({ config: STATEFUL, properties: { emitter, listener: { triggerId: 'gone' } } })
    await inspector.toggle(LISTENS)
    expect(inspector.updated()).not.toHaveProperty('listener')
    expect(inspector.updated().emitter).toEqual(emitter)
    expect(inspector.fields(LISTENS)).toEqual([])
  })
})

describe('TESS-415: triggers of enemies', () => {
  const enemies = ['e1', 'e2'].map((id, x) => ({ id, enemyTypeId: '7', x, y: 0, facing: 'down' as const, returns: 'on_room_exit' as const, triggerId: 'cleared' }))

  it('are offered to listeners once', async () => {
    const inspector = await renderObjectInspector({ config: STATEFUL, enemies })
    await inspector.toggle(LISTENS)
    expect(inspector.updated().listener).toEqual({ triggerId: 'cleared' })
    expect(await inspector.options(LISTENS, 'Trigger IDs')).toEqual(['cleared'])
  })

  it('cannot be sent by an object, too', async () => {
    const inspector = await renderObjectInspector({ properties: { emitter: { triggerId: 'lever', condition: 'on_touched' } }, enemies })
    expect(inspector.hasText('Trigger ID already in use on this map')).toBe(false)
    await inspector.type(EMITS, 'Trigger ID', 'cleared')
    expect(inspector.hasText('Trigger ID already in use on this map')).toBe(true)
  })
})
