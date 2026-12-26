// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeObject, makeObjectType } from '../../__tests__/harness/fixtures'
import { objectIsSolid } from '../../model/objectSolidity'
import type { ObjectInstanceProperties, ObjectStateDef } from '../../model/types'
import { GameEngine } from '../../preview/engine/GameEngine'
import { renderObjectInspector } from './objectInspectorHarness'

const CLOSED: ObjectStateDef = { id: 'closed', name: 'Closed', sprite: { tileIndex: 1 }, collision: 'solid' }
const OPEN: ObjectStateDef = { id: 'open', name: 'Open', sprite: { tileIndex: 2 }, collision: 'passable' }
const STATEFUL = { isStateful: true, stateDefs: [CLOSED, OPEN] }

/** What the preview shows for the properties after saving and loading them. */
function previewOf(properties: ObjectInstanceProperties) {
  const type = makeObjectType('100', 'Gate', 0)
  const objectType = { ...type, config: { ...type.config, ...STATEFUL } }
  const object = { ...makeObject('gate', '100', 0, 0), properties: JSON.parse(JSON.stringify(properties)) as ObjectInstanceProperties }
  return {
    tileIndex: GameEngine.prototype['objectBaseTileIndex'](object, objectType),
    solid: objectIsSolid(object, objectType),
  }
}

describe('TESS-153: initial state', () => {
  it('decides the sprite and the collision in the preview, also after another edit', async () => {
    const inspector = await renderObjectInspector({ config: STATEFUL })
    await inspector.choose('State', 'Initial state', 'Open')
    expect(inspector.updated()).toMatchObject({ initialStateId: 'open', currentState: 'open' })
    expect(previewOf(inspector.updated())).toEqual({ tileIndex: 2, solid: false })

    await inspector.choose('Reset', 'Reset behavior', 'On respawn')
    expect(previewOf(inspector.updated())).toEqual({ tileIndex: 2, solid: false })

    await inspector.choose('State', 'Initial state', 'Closed')
    expect(previewOf(inspector.updated())).toEqual({ tileIndex: 1, solid: true })
  })

  it('replaces a different current state with the next edit', async () => {
    const inspector = await renderObjectInspector({ config: STATEFUL, properties: { initialStateId: 'open', currentState: 'closed' } })
    expect(inspector.value('State', 'Initial state')).toBe('open')
    await inspector.choose('Reset', 'Reset behavior', 'On respawn')
    expect(inspector.updated().currentState).toBe('open')
  })

  it.each(['open', 'Open'])('shows the saved current state "%s" if there is no initial state', async (currentState) => {
    const inspector = await renderObjectInspector({ config: STATEFUL, properties: { currentState } })
    expect(inspector.value('State', 'Initial state')).toBe('open')
    await inspector.choose('Reset', 'Reset behavior', 'On respawn')
    expect(previewOf(inspector.updated())).toEqual({ tileIndex: 2, solid: false })
  })

  it('keeps a visual state that is not one of the states', async () => {
    const inspector = await renderObjectInspector({
      config: { ...STATEFUL, states: [{ name: 'broken', tileIndex: 0 }] },
      properties: { initialStateId: 'open', currentState: 'broken' },
    })
    await inspector.choose('Reset', 'Reset behavior', 'On respawn')
    expect(inspector.updated()).toMatchObject({ initialStateId: 'open', currentState: 'broken' })
  })
})

describe('TESS-154: properties without a control', () => {
  const legacy = { firesTriggerId: 'bell', respondsToTriggerId: 'gate', dialogue: 'Hello' } as Partial<ObjectInstanceProperties>

  it('are kept when the reset behavior, the state and the movement change', async () => {
    const inspector = await renderObjectInspector({ config: STATEFUL, properties: legacy })
    await inspector.choose('Reset', 'Reset behavior', 'On respawn')
    expect(inspector.updated()).toMatchObject({ ...legacy, resetBehavior: 'on_respawn' })
    await inspector.choose('State', 'Initial state', 'Open')
    expect(inspector.updated()).toMatchObject({ ...legacy, initialStateId: 'open' })
    await inspector.choose('Movement', 'Pattern', 'Push once')
    expect(inspector.updated()).toMatchObject(legacy)
  })

  it('do not bring back a removed emitter or listener', async () => {
    const inspector = await renderObjectInspector({
      config: STATEFUL,
      properties: { ...legacy, emitter: { triggerId: 'a', condition: 'on_touched' }, listener: { triggerId: 'b' } },
    })
    await inspector.toggle('Sends trigger')
    await inspector.toggle('Listens to trigger')
    await inspector.choose('Reset', 'Reset behavior', 'On respawn')
    expect(inspector.updated()).not.toHaveProperty('emitter')
    expect(inspector.updated()).not.toHaveProperty('listener')
    expect(inspector.updated()).toMatchObject(legacy)
  })
})

describe('TESS-273: states of the tile', () => {
  it('are shown read-only instead of the collision of the object', async () => {
    const inspector = await renderObjectInspector({
      config: { ...STATEFUL, stateTransitions: [{ id: 't', fromStateId: 'closed', toStateId: 'open' }] },
    })
    expect(inspector.hasSection('Collision')).toBe(false)
    expect(['Closed', 'Solid', 'Open', 'Passable'].filter((text) => !inspector.hasText(text))).toEqual([])
    expect(inspector.fields('State')).toEqual(['Initial state'])
    await inspector.click('State', 'Edit states in the tileset')
    expect(inspector.onEditTile).toHaveBeenCalledWith(expect.objectContaining({ id: '100' }))
    expect(inspector.onUpdate).not.toHaveBeenCalled()
  })

  it('are not shown for other objects, which have a collision', async () => {
    const inspector = await renderObjectInspector()
    expect([inspector.hasSection('State'), inspector.hasSection('Collision')]).toEqual([false, true])
  })
})

describe('TESS-276: options with an effect', () => {
  const SECTIONS = ['State', 'Collision', 'Sends trigger', 'Listens to trigger', 'Reset', 'Movement', 'Push direction', 'Interaction']
  const sections = (inspector: Awaited<ReturnType<typeof renderObjectInspector>>) => SECTIONS.filter(inspector.hasSection)

  it('has these sections for an object with states', async () => {
    const inspector = await renderObjectInspector({ config: STATEFUL })
    expect(sections(inspector)).toEqual(['State', 'Sends trigger', 'Listens to trigger', 'Reset', 'Movement', 'Interaction'])
    await inspector.toggle('Sends trigger')
    expect(inspector.fields('Sends trigger')).toEqual(['Trigger ID'])
  })

  it.each([['without states', {}], ['whose tile has an empty list of states', { isStateful: true, stateDefs: [] }]])('has these sections for an object %s', async (_name, config) => {
    const inspector = await renderObjectInspector({ config })
    expect(sections(inspector)).toEqual(['Collision', 'Sends trigger', 'Listens to trigger', 'Movement', 'Interaction'])
  })

  it('has these sections for an object that can be pushed', async () => {
    const inspector = await renderObjectInspector({ properties: { movement: { pattern: 'push_once' } } })
    expect(sections(inspector)).toEqual(['Collision', 'Sends trigger', 'Listens to trigger', 'Reset', 'Movement', 'Push direction', 'Interaction'])
  })

  it.each<[string, Partial<ObjectInstanceProperties>]>([
    ['an interaction', { interaction: { type: 'collect' } }],
    ['a listener', { listener: { triggerId: 'go' } }],
    ['a saved reset behavior', { resetBehavior: 'on_room_exit' }],
  ])('has the section "Reset" for an object with %s', async (_name, properties) => {
    const inspector = await renderObjectInspector({ properties })
    expect(sections(inspector)).toContain('Reset')
  })

  it('offers all moments for a reset and saves the chosen one for the object', async () => {
    const inspector = await renderObjectInspector({ properties: { movement: { pattern: 'push_infinite' } } })
    expect(inspector.value('Reset', 'Reset behavior')).toBe('never')
    await inspector.choose('Reset', 'Reset behavior', 'On leaving the map group')
    expect(inspector.updated()).toMatchObject({ resetBehavior: 'on_group_exit', movement: { pattern: 'push_infinite' } })
    expect(inspector.value('Reset', 'Reset behavior')).toBe('on_group_exit')
    expect(await inspector.options('Reset', 'Reset behavior')).toEqual(['Never', 'On leaving the map', 'On leaving the map group', 'On respawn'])
  })

  it('offers only movements of the preview, but keeps a saved one', async () => {
    const inspector = await renderObjectInspector()
    expect(await inspector.options('Movement', 'Pattern')).toEqual(['Fixed', 'Push once', 'Push infinite'])
  })

  it('shows a saved movement without an effect until it is changed', async () => {
    const movement = { pattern: 'patrol' as const, direction: 'horizontal' as const, speed: 2, patrolDistance: 3 }
    const inspector = await renderObjectInspector({ properties: { movement } })
    expect(inspector.value('Movement', 'Pattern')).toBe('patrol')
    expect(inspector.fields('Movement')).toEqual(['Pattern'])
    expect(inspector.hasText('The preview does not support this movement yet.')).toBe(true)
    await inspector.click('Collision', 'Solid')
    expect(inspector.updated().movement).toEqual(movement)
    await inspector.choose('Movement', 'Pattern', 'Push once')
    expect(inspector.updated().movement).toEqual({ pattern: 'push_once' })
    expect(await inspector.options('Movement', 'Pattern')).toEqual(['Fixed', 'Push once', 'Push infinite'])
  })

  it.each([[[], false], [[{ name: 'lit', tileIndex: 1 }], true]])('offers "Toggle state" only for older visual states: %j', async (states, isOffered) => {
    const inspector = await renderObjectInspector({ config: { states } })
    expect((await inspector.options('Interaction', 'Type')).includes('Toggle state')).toBe(isOffered)
  })
})

describe('TESS-295: what starts the transitions', () => {
  const TRANSITIONS = [{ id: 't1', fromStateId: 'closed', toStateId: 'open' }, { id: 't2', fromStateId: 'open', toStateId: 'closed' }]
  const config = { ...STATEFUL, stateTransitions: TRANSITIONS }
  const NAME = 'Transitions'
  const OPENS = 'Closed → Open'
  const NO_LISTENER = '"On trigger" needs a trigger ID in "Listens to trigger".'

  it('is set for each transition of the placed object', async () => {
    const inspector = await renderObjectInspector({ config })
    expect(inspector.fields(NAME)).toEqual([OPENS, 'Open → Closed'])
    expect(inspector.value(NAME, OPENS)).toBe('never')
    expect(await inspector.options(NAME, OPENS)).toEqual(['Never', 'On interact', 'On touched', 'On trigger'])
    await inspector.choose(NAME, OPENS, 'On touched')
    await inspector.choose(NAME, 'Open → Closed', 'On trigger')
    expect(inspector.updated().transitionRules).toEqual({ t1: { condition: 'on_touched' }, t2: { condition: 'on_trigger' } })
    expect(inspector.hasText(NO_LISTENER)).toBe(true)
    await inspector.toggle('Listens to trigger')
    expect(inspector.hasText(NO_LISTENER)).toBe(false)
    await inspector.choose(NAME, OPENS, 'Never')
    expect(inspector.updated().transitionRules).toEqual({ t2: { condition: 'on_trigger' } })
  })

  it('can need an item, which is used up or not', async () => {
    const inspector = await renderObjectInspector({ config, properties: { transitionRules: { t1: { condition: 'on_touched' } } } })
    const requirement = () => inspector.updated().transitionRules?.t1.requirement
    expect(inspector.hasLabel('Use up')).toBe(false)
    await inspector.choose(NAME, 'Required item', 'Small key')
    expect(requirement()).toEqual({ item: 'small_key', consume: true })
    await inspector.toggle(NAME)
    expect(requirement()).toEqual({ item: 'small_key', consume: false })
    await inspector.choose(NAME, 'Required item', 'Equipment')
    await inspector.type(NAME, 'Item ID', 'sword')
    expect(requirement()).toEqual({ item: 'equipment', itemId: 'sword', consume: false })
    await inspector.choose(NAME, OPENS, 'On interact')
    expect(inspector.updated().transitionRules?.t1).toEqual({ condition: 'on_interact', requirement: { item: 'equipment', itemId: 'sword', consume: false } })
    await inspector.choose(NAME, 'Required item', 'None')
    expect(inspector.updated().transitionRules?.t1).toEqual({ condition: 'on_interact' })
  })

  it('can be a push only for an object that can be pushed, or if it was saved', async () => {
    const pushable = await renderObjectInspector({ config, properties: { movement: { pattern: 'push_once' } } })
    expect(await pushable.options(NAME, OPENS)).toContain('On pushed')
  })

  it('keeps a saved push condition of a fixed object', async () => {
    const inspector = await renderObjectInspector({ config, properties: { transitionRules: { t1: { condition: 'on_pushed' } } } })
    expect(await inspector.options(NAME, OPENS)).toContain('On pushed')
  })

  it('is not offered without transitions', async () => {
    const inspector = await renderObjectInspector({ config: STATEFUL })
    expect(inspector.hasSection(NAME)).toBe(false)
    expect(inspector.hasText('No transitions defined.')).toBe(true)
  })
})

describe('TESS-216: interaction "Talk"', () => {
  it('shows and changes the text, and has no text field otherwise', async () => {
    const inspector = await renderObjectInspector({ properties: { interaction: { type: 'talk' }, dialogue: 'Hello' } })
    const field = () => inspector.section('Interaction').querySelector<HTMLTextAreaElement>('textarea:not([aria-hidden])')
    expect(field()?.value).toBe('Hello')
    await inspector.type('Interaction', 'Text', 'Hello\nagain')
    expect(inspector.updated()).toMatchObject({ interaction: { type: 'talk' }, dialogue: 'Hello\nagain' })
    await inspector.choose('Interaction', 'Type', 'Trigger')
    expect(field()).toBeNull()
  })
})

describe('TESS-28: interaction "Trigger"', () => {
  it('shows a saved trigger and changes its ID', async () => {
    const inspector = await renderObjectInspector({ properties: { interaction: { type: 'trigger', triggerId: 'x' } } })
    expect(inspector.value('Interaction', 'Type')).toBe('trigger')
    expect(await inspector.options('Interaction', 'Type')).toContain('Trigger')
    expect(inspector.value('Interaction', 'Fire trigger ID')).toBe('x')
    await inspector.type('Interaction', 'Fire trigger ID', 'gate')
    expect(inspector.updated().interaction).toEqual({ type: 'trigger', triggerId: 'gate' })
  })

  it('can be chosen for any object', async () => {
    const inspector = await renderObjectInspector()
    await inspector.choose('Interaction', 'Type', 'Trigger')
    expect(inspector.updated().interaction).toEqual({ type: 'trigger', triggerId: '' })
    expect(inspector.fields('Interaction')).toEqual(['Type', 'Fire trigger ID'])
  })
})

it('offers the reset of an object that reacts to items', async () => {
  const contactReactions = { hitPoints: 2, defeatStateId: null, responses: [{ contactTag: 'blade', type: 'damage' as const }] }
  const inspector = await renderObjectInspector({ config: { contactReactions } })
  await inspector.choose('Reset', 'Reset behavior', 'On respawn')
  expect(inspector.updated().resetBehavior).toBe('on_respawn')
})
