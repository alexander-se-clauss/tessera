// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeEvent } from '../../__tests__/harness/fixtures'
import type { ObjectStateDef } from '../../model/types'
import { makeEmitter, renderObjectInspector } from './objectInspectorHarness'

const EMITS = 'Sends trigger'
const LISTENS = 'Listens to trigger'
const NO_TRANSITION = 'No transition starts "On trigger". Set one above, or choose a state here.'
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
    expect(inspector.hasText('Sent each time the state changes.')).toBe(true)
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

  it('TESS-27: shows the message about a used ID and the border of the field in red', async () => {
    const inspector = await renderObjectInspector({
      properties: { emitter: { triggerId: 'a', condition: 'on_touched' } },
      others: [makeEmitter('other', 'a')],
    })
    const message = [...inspector.section(EMITS).querySelectorAll('p')].find((element) => element.textContent === 'Trigger ID already in use on this map')!
    expect(getComputedStyle(message).color).toBe('#f44336')
    expect(getComputedStyle(inspector.section(EMITS).querySelector('fieldset')!).borderColor).toBe('#f44336')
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
  it('is only offered for stateful objects, even if the object has a listener', async () => {
    const inspector = await renderObjectInspector({ properties: { listener: { triggerId: 'a' } }, others: [makeEmitter('a', 'a')] })
    expect(inspector.hasSection(LISTENS)).toBe(false)
    await inspector.toggle(EMITS)
    expect(inspector.updated().listener).toEqual({ triggerId: 'a' })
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
    expect(await inspector.options(LISTENS, 'Trigger ID')).toEqual(['lever', 'plate'])
  })

  it('changes the trigger and the target state', async () => {
    const inspector = await renderObjectInspector({
      config: STATEFUL,
      properties: { listener: { triggerId: 'lever', targetStateId: 'closed' } },
      others: [makeEmitter('a', 'lever'), makeEmitter('b', 'plate')],
    })
    await inspector.choose(LISTENS, 'Trigger ID', 'plate')
    expect(inspector.updated().listener).toEqual({ triggerId: 'plate', targetStateId: 'closed' })
    await inspector.choose(LISTENS, 'Target state', 'Open')
    expect(inspector.updated().listener).toEqual({ triggerId: 'plate', targetStateId: 'open' })
  })

  it('does not offer the trigger of the object itself or an empty ID', async () => {
    const inspector = await renderObjectInspector({
      config: STATEFUL,
      properties: { emitter: { triggerId: 'own', condition: 'on_touched' } },
      others: [makeEmitter('a', ''), makeEmitter('b', 'plate')],
    })
    await inspector.toggle(LISTENS)
    expect(await inspector.options(LISTENS, 'Trigger ID')).toEqual(['plate'])
  })

  it('has a disabled trigger field when the map has no emitter', async () => {
    const inspector = await renderObjectInspector({ config: STATEFUL })
    await inspector.toggle(LISTENS)
    expect(inspector.updated().listener).toEqual({ triggerId: '', targetStateId: undefined })
    expect(inspector.isDisabled(LISTENS, 'Trigger ID')).toBe(true)
    expect(inspector.hasText('Trigger no longer exists')).toBe(false)
    await inspector.choose(LISTENS, 'Target state', 'Open')
    expect(inspector.updated().listener).toEqual({ triggerId: '', targetStateId: 'open' })
  })

  it.each([
    ['without other emitters', [], ['gone']],
    ['with other emitters', [makeEmitter('a', 'lever')], ['gone', 'lever']],
  ])('warns about a trigger that no longer exists, %s', async (_name, others, options) => {
    const inspector = await renderObjectInspector({ config: STATEFUL, properties: { listener: { triggerId: 'gone' } }, others })
    expect(inspector.hasText('Trigger no longer exists')).toBe(true)
    expect(inspector.isDisabled(LISTENS, 'Trigger ID')).toBe(false)
    expect(inspector.value(LISTENS, 'Trigger ID')).toBe('gone')
    expect(await inspector.options(LISTENS, 'Trigger ID')).toEqual(options)
  })

  it('TESS-159: offers the triggers of events, each ID once', async () => {
    const trigger = (id: number, triggerId: string) => makeEvent(id, 0, 0, { properties: { interaction: { type: 'trigger', triggerId } } })
    const inspector = await renderObjectInspector({
      config: STATEFUL,
      properties: { listener: { triggerId: 'gate' } },
      others: [makeEmitter('a', 'lever')],
      events: [trigger(1, 'gate'), trigger(2, 'lever'), trigger(3, 'gate')],
    })
    expect(inspector.hasText('Trigger no longer exists')).toBe(false)
    expect(await inspector.options(LISTENS, 'Trigger ID')).toEqual(['lever', 'gate'])
  })

  it('follows the transitions without a target state', async () => {
    const stateTransitions = [{ id: 't', fromStateId: 'closed', toStateId: 'open' }]
    const properties = { transitionRules: { t: { condition: 'on_trigger' as const } } }
    const inspector = await renderObjectInspector({ config: { ...STATEFUL, stateTransitions }, properties, others: [makeEmitter('a', 'lever')] })
    await inspector.toggle(LISTENS)
    expect(inspector.updated().listener).toEqual({ triggerId: 'lever', targetStateId: undefined })
    expect(inspector.hasText(NO_TRANSITION)).toBe(false)
    await inspector.choose(LISTENS, 'Target state', 'Open')
    expect(inspector.updated().listener).toEqual({ triggerId: 'lever', targetStateId: 'open' })
    await inspector.choose(LISTENS, 'Target state', 'Follow the transitions')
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
  const enemies = ['e1', 'e2'].map((id, x) => ({ id, enemyTypeId: '7', x, y: 0, facing: 'down' as const, triggerId: 'cleared' }))

  it('are offered to listeners once', async () => {
    const inspector = await renderObjectInspector({ config: STATEFUL, enemies })
    await inspector.toggle(LISTENS)
    expect(inspector.updated().listener).toEqual({ triggerId: 'cleared' })
    expect(await inspector.options(LISTENS, 'Trigger ID')).toEqual(['cleared'])
  })

  it('cannot be sent by an object, too', async () => {
    const inspector = await renderObjectInspector({ properties: { emitter: { triggerId: 'lever', condition: 'on_touched' } }, enemies })
    expect(inspector.hasText('Trigger ID already in use on this map')).toBe(false)
    await inspector.type(EMITS, 'Trigger ID', 'cleared')
    expect(inspector.hasText('Trigger ID already in use on this map')).toBe(true)
  })
})
