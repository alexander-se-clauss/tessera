// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { readPlacementHelp } from '../../__tests__/harness/placementHelp'
import { makeObject, makeObjectType } from '../../__tests__/harness/fixtures'
import { objectIsSolid } from '../../model/objectSolidity'
import type { ObjectInstanceProperties, ObjectStateDef } from '../../model/types'
import { GameEngine } from '../../preview/engine/GameEngine'
import { renderObjectInspector } from './objectInspectorHarness'

const CLOSED: ObjectStateDef = { id: 'closed', name: 'Closed', sprite: { tileIndex: 1 }, collision: 'solid' }
const OPEN: ObjectStateDef = { id: 'open', name: 'Open', sprite: { tileIndex: 2 }, collision: 'passable' }
const ITEMS = [['sword', 'Iron sword'], ['bow', 'Bow']].map(([id, name]) => ({ id, name, icon: null, actionSetId: null }))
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

it('TESS-527: objects without states keep both collision choices without a default caption', async () => {
  const inspector = await renderObjectInspector()
  expect(inspector.hasText('Default from tile')).toBe(false)
  await inspector.click('Collision', 'Passable')
  expect(inspector.updated().solidOverride).toBe(false)
  await inspector.click('Collision', 'Solid')
  expect(inspector.updated().solidOverride).toBe(true)
})

describe('TESS-153: initial state', () => {
  it('decides the sprite and the collision in the preview, also after another edit', async () => {
    const inspector = await renderObjectInspector({ config: STATEFUL })
    expect(await readPlacementHelp('initial state')).toBe('Solid')
    expect(inspector.onUpdate).not.toHaveBeenCalled()
    await inspector.choose('State', 'Initial state', 'Open')
    expect(await readPlacementHelp('initial state')).toBe('Passable')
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
  it('TESS-519: show only the selected initial state', async () => {
    const inspector = await renderObjectInspector({
      config: { ...STATEFUL, stateTransitions: [{ id: 't', fromStateId: 'closed', toStateId: 'open' }] },
    })
    expect(inspector.hasSection('Collision')).toBe(false)
    expect(inspector.hasText('Passable')).toBe(false)
    expect(inspector.hasText('1 transition')).toBe(true)
    expect(inspector.fields('State')).toEqual(['Initial state'])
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

describe('TESS-442: what starts the transitions', () => {
  const TRANSITIONS = [{ id: 't1', fromStateId: 'closed', toStateId: 'open' }, { id: 't2', fromStateId: 'open', toStateId: 'closed' }]
  const config = { ...STATEFUL, stateTransitions: TRANSITIONS }
  const NAME = 'Transitions'
  const CONDITION = 'Condition'
  const REPLACE = 'Use a single rule'
  const REMOVE = 'Remove required item'
  const NO_LISTENER = '"On trigger" needs a trigger ID in "Listens to trigger".'
  const NO_TRIGGER_TRANSITION = 'No transition starts "On trigger". Set one above, or choose another reaction.'
  const KEY = { item: 'small_key', consume: true }
  const buttons = (inspector: Awaited<ReturnType<typeof renderObjectInspector>>) => [...inspector.section(NAME).querySelectorAll('button')].map(({ textContent }) => textContent)

  it('is set once for the object, whatever the number of transitions is', async () => {
    const inspector = await renderObjectInspector({ config })
    expect(inspector.hasText('2 transitions')).toBe(true)
    expect(['Closed → Open', 'Open → Closed'].filter(inspector.hasText)).toHaveLength(0)
    expect(inspector.fields(NAME)).toEqual([CONDITION])
    expect(inspector.value(NAME, CONDITION)).toBe('never')
    expect(await inspector.options(NAME, CONDITION)).toEqual(['Never', 'On interact', 'On touched', 'On trigger'])
    await inspector.choose(NAME, CONDITION, 'On touched')
    expect(inspector.updated().transitionRule).toEqual({ condition: 'on_touched' })
    await inspector.choose(NAME, CONDITION, 'Never')
    expect(inspector.updated()).not.toHaveProperty('transitionRule')
  })

  it('needs a listener for "On trigger"', async () => {
    const inspector = await renderObjectInspector({ config })
    await inspector.choose(NAME, CONDITION, 'On trigger')
    expect(inspector.hasText(NO_LISTENER)).toBe(true)
    await inspector.toggle('Listens to trigger')
    expect([inspector.hasText(NO_LISTENER), inspector.hasText(NO_TRIGGER_TRANSITION)]).toEqual([false, false])
    await inspector.choose(NAME, CONDITION, 'On touched')
    expect(inspector.hasText(NO_TRIGGER_TRANSITION)).toBe(true)
  })

  it('can need an item, which is used up or not', async () => {
    const inspector = await renderObjectInspector({ config, items: ITEMS, properties: { transitionRule: { condition: 'on_touched' } } })
    const rule = () => inspector.updated().transitionRule
    expect(inspector.hasLabel('Use up')).toBe(false)
    await inspector.choose(NAME, 'Required item', 'Small key')
    expect(rule()).toEqual({ condition: 'on_touched', requirement: KEY })
    await inspector.toggle(NAME)
    expect(rule()?.requirement).toEqual({ item: 'small_key', consume: false })
    await inspector.choose(NAME, 'Required item', 'Item')
    await inspector.choose(NAME, 'Item', 'Iron sword')
    await inspector.choose(NAME, CONDITION, 'On interact')
    expect(rule()).toEqual({ condition: 'on_interact', requirement: { item: 'equipment', itemId: 'sword', consume: false } })
    await inspector.choose(NAME, 'Required item', 'None')
    expect(rule()).toEqual({ condition: 'on_interact' })
  })

  it('offers an item for the conditions of the player, and removes it with "On trigger"', async () => {
    const inspector = await renderObjectInspector({ config, properties: { movement: { pattern: 'push_once' } } })
    for (const condition of ['On interact', 'On touched', 'On pushed']) {
      await inspector.choose(NAME, CONDITION, condition)
      expect(inspector.fields(NAME), condition).toEqual([CONDITION, 'Required item'])
    }
    await inspector.choose(NAME, 'Required item', 'Small key')
    expect(inspector.fields(NAME)).toEqual([CONDITION, 'Required item', 'Use up'])
    await inspector.choose(NAME, CONDITION, 'On trigger')
    expect(inspector.updated().transitionRule).toStrictEqual({ condition: 'on_trigger' })
    expect([inspector.fields(NAME), buttons(inspector)]).toEqual([[CONDITION], []])
  })

  it('keeps a saved push condition of a fixed object', async () => {
    const inspector = await renderObjectInspector({ config, properties: { transitionRule: { condition: 'on_pushed' } } })
    expect(await inspector.options(NAME, CONDITION)).toContain('On pushed')
  })

  it('is not offered without transitions', async () => {
    const inspector = await renderObjectInspector({ config: STATEFUL })
    expect(inspector.hasSection(NAME)).toBe(false)
    expect(inspector.hasText('No transitions defined.')).toBe(true)
  })

  it('shows equal saved rules as the single rule, and replaces them only when it is changed', async () => {
    const saved = { condition: 'on_interact' as const, requirement: KEY }
    const transitionRules = { t1: saved, t2: saved }
    const inspector = await renderObjectInspector({ config, properties: { transitionRules } })
    expect([inspector.value(NAME, CONDITION), inspector.value(NAME, 'Required item'), buttons(inspector)]).toEqual(['on_interact', 'small_key', []])
    expect(inspector.onUpdate).not.toHaveBeenCalled()
    await inspector.choose('Reset', 'Reset behavior', 'On respawn')
    expect(inspector.updated().transitionRules).toEqual(transitionRules)
    expect(inspector.updated()).not.toHaveProperty('transitionRule')
    await inspector.choose(NAME, CONDITION, 'On touched')
    expect(inspector.updated().transitionRule).toEqual({ condition: 'on_touched', requirement: KEY })
    expect(inspector.updated()).not.toHaveProperty('transitionRules')
  })

  it('shows different saved rules read-only until they are replaced', async () => {
    const transitionRules = { t1: { condition: 'on_interact' as const, requirement: { item: 'equipment', itemId: 'sword', consume: true } }, t2: { condition: 'on_trigger' as const } }
    const inspector = await renderObjectInspector({ config, items: ITEMS, properties: { transitionRules } })
    expect(inspector.fields(NAME)).toEqual([])
    expect(inspector.section(NAME).textContent).toContain('different rules')
    expect(inspector.section(NAME).textContent).toContain('On interact, needs Iron sword (used up)')
    expect(inspector.hasText(NO_LISTENER)).toBe(true)
    await inspector.toggle('Listens to trigger')
    expect(inspector.hasText(NO_TRIGGER_TRANSITION)).toBe(false)
    expect(inspector.updated().transitionRules).toEqual(transitionRules)
    await inspector.click(NAME, REPLACE)
    expect(inspector.updated().transitionRule).toEqual(transitionRules.t1)
    expect(inspector.updated()).not.toHaveProperty('transitionRules')
    expect(inspector.fields(NAME)).toEqual([CONDITION, 'Required item', 'Item', 'Use up'])
  })

  it('treats "Never" for one transition as different rules, and takes over no item for a trigger', async () => {
    const inspector = await renderObjectInspector({ config, properties: { transitionRules: { t2: { condition: 'on_trigger', requirement: KEY } } } })
    expect(inspector.section(NAME).textContent).toContain('different rules')
    expect(inspector.onUpdate).not.toHaveBeenCalled()
    await inspector.click(NAME, REPLACE)
    expect(inspector.updated().transitionRule).toStrictEqual({ condition: 'on_trigger' })
  })

  it('shows a saved item of "On trigger" until it is removed', async () => {
    const saved = { condition: 'on_trigger' as const, requirement: KEY }
    const inspector = await renderObjectInspector({ config, properties: { transitionRules: { t1: saved, t2: saved } } })
    expect([inspector.fields(NAME), inspector.hasText('Required item: Small key (used up)'), buttons(inspector)]).toEqual([[CONDITION], true, [REMOVE]])
    expect(inspector.onUpdate).not.toHaveBeenCalled()
    await inspector.click(NAME, REMOVE)
    expect(inspector.updated().transitionRule).toStrictEqual({ condition: 'on_trigger' })
    expect(buttons(inspector)).toEqual([])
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

describe('TESS-526: reset of a destructible object', () => {
  const contactReactions = { destructible: true, hitPoints: 1, defeatStateId: null, responses: [] }
  const FIELD = ['Reset', 'Reset behavior'] as const

  it('follows its tile, and can have an override', async () => {
    const inspector = await renderObjectInspector({ config: { contactReactions }, properties: { resetBehavior: 'on_group_exit' } })
    expect(inspector.value(...FIELD)).toBe('inherit')
    expect(inspector.hasText('From the tile: On leaving the map')).toBe(true)
    expect(await inspector.options(...FIELD)).toEqual(['Use tile default', 'Never (destroyed only once)', 'On leaving the map', 'On leaving the map group', 'On respawn'])
    await inspector.choose(...FIELD, 'Never (destroyed only once)')
    expect(inspector.updated().resetOverride).toBe('never')
    expect(inspector.hasText('From the tile: On leaving the map')).toBe(false)
    // The same as the default, but it stays when the default changes.
    await inspector.choose(...FIELD, 'On leaving the map')
    expect(inspector.updated().resetOverride).toBe('on_room_exit')
    await inspector.choose(...FIELD, 'Use tile default')
    expect(JSON.parse(JSON.stringify(inspector.updated()))).not.toHaveProperty('resetOverride')
    expect(inspector.hasText('From the tile: On leaving the map')).toBe(true)
  })

  it('shows the default of the tile', async () => {
    const inspector = await renderObjectInspector({ config: { contactReactions: { ...contactReactions, resetBehavior: 'never' } } })
    expect(inspector.hasText('From the tile: Never (destroyed only once)')).toBe(true)
  })

  it('does not speak of destruction for a tile that only changes its state', async () => {
    const responses = [{ contactTag: 'fire', type: 'switch_state' as const, stateId: 'open' }]
    const inspector = await renderObjectInspector({ config: { ...STATEFUL, contactReactions: { hitPoints: 1, defeatStateId: null, responses } } })
    expect(await inspector.options('Reset', 'Reset behavior')).toEqual(['Never', 'On leaving the map', 'On leaving the map group', 'On respawn'])
  })
})

describe('TESS-514: drops', () => {
  const contactReactions = { destructible: true, hitPoints: 1, defeatStateId: null, responses: [] }
  const drops = { heart: 25, rupee1: 6, rupee5: 3, rupee10: 1 }

  it('are only offered for a destructible tile, and are not the loot of a chest', async () => {
    const inspector = await renderObjectInspector({ config: { contactReactions, drops }, properties: { interaction: { type: 'collect', lootType: 'rupee', lootAmount: 5 } } })
    await inspector.choose('Drops', 'Chances', 'No drops')
    expect(inspector.updated().drops).toEqual({ heart: 0, rupee1: 0, rupee5: 0, rupee10: 0 })
    expect(inspector.updated().interaction).toEqual({ type: 'collect', lootType: 'rupee', lootAmount: 5 })
    await inspector.choose('Drops', 'Chances', 'Inherit')
    expect(inspector.updated().drops).toBeUndefined()
    expect((await renderObjectInspector()).hasSection('Drops')).toBe(false)
  })

  it('of an object stay visible when its tile is not destructible anymore', async () => {
    const inspector = await renderObjectInspector({ config: { contactReactions: { ...contactReactions, destructible: false } }, properties: { drops } })
    expect(inspector.hasText('This has no effect, because the tile is not destructible.')).toBe(true)
    await inspector.choose('Drops', 'Chances', 'Inherit')
    expect(inspector.hasSection('Drops')).toBe(false)
  })
})

const TRANSITION = { id: 't1', fromStateId: 'closed', toStateId: 'open' }
const MISSING = 'This item does not exist in the project.'
const CREATE = 'Create items in Player → Configure player….'
const QUEST_HINT = 'Quest items are not shown in the inventory.'

describe.each([
  {
    place: 'loot', section: 'Interaction', kind: 'Loot',
    propertiesOf: (itemType: string, itemId?: string): Partial<ObjectInstanceProperties> => ({ interaction: { type: 'collect', lootType: itemType, itemId } as never }),
    saved: ({ interaction }: ObjectInstanceProperties) => {
      const { lootType, itemId } = interaction as { lootType?: string; itemId?: string }
      return [lootType, itemId]
    },
  },
  {
    place: 'the required item of the transitions', section: 'Transitions', kind: 'Required item',
    propertiesOf: (item: string, itemId?: string): Partial<ObjectInstanceProperties> => ({ transitionRule: { condition: 'on_interact', requirement: { item, itemId, consume: true } } }),
    saved: ({ transitionRule }: ObjectInstanceProperties) => [transitionRule?.requirement?.item, transitionRule?.requirement?.itemId],
  },
])('TESS-422: $place', ({ section, kind, propertiesOf, saved }) => {
  const open = (itemType: string, itemId?: string, items = ITEMS) => renderObjectInspector({
    config: { ...STATEFUL, stateTransitions: [TRANSITION] }, items, properties: propertiesOf(itemType, itemId),
  })

  it('offers the items of the project by name and saves the ID', async () => {
    const inspector = await open('small_key')
    await inspector.choose(section, kind, 'Item')
    expect(inspector.hasLabel('Item ID')).toBe(false)
    expect(await inspector.options(section, 'Item')).toEqual(['(Choose an item)', 'Iron sword', 'Bow'])
    await inspector.choose(section, 'Item', 'Bow')
    expect(saved(inspector.updated())).toEqual(['equipment', 'bow'])
  })

  it('keeps and marks an unknown ID until another item is chosen', async () => {
    const inspector = await open('equipment', 'gone')
    expect([inspector.value(section, 'Item'), inspector.hasText(MISSING), inspector.onUpdate.mock.calls]).toEqual(['gone', true, []])
    expect(await inspector.options(section, 'Item')).toContain('Missing: gone')
    await inspector.choose(section, 'Item', 'Bow')
    expect([inspector.value(section, 'Item'), inspector.hasText(MISSING)]).toEqual(['bow', false])
  })

  it('cannot be chosen without items, and tells where to create them', async () => {
    const inspector = await open('equipment', undefined, [])
    expect([inspector.isDisabled(section, 'Item'), inspector.hasText(CREATE)]).toEqual([true, true])
    const missing = await open('equipment', 'gone', [])
    expect([missing.isDisabled(section, 'Item'), missing.value(section, 'Item'), missing.hasText(`${MISSING} ${CREATE}`)]).toEqual([true, 'gone', true])
  })

  it('has a free ID and a hint for a quest item', async () => {
    const inspector = await open('custom', 'gem')
    expect([inspector.value(section, 'Item ID'), inspector.hasText(QUEST_HINT)]).toEqual(['gem', true])
    await inspector.type(section, 'Item ID', 'rope')
    expect(saved(inspector.updated())).toEqual(['custom', 'rope'])
  })

  it('shows a project item that was saved as "Custom", and can become a quest item', async () => {
    const inspector = await open('custom', 'sword')
    expect([inspector.value(section, kind), inspector.value(section, 'Item'), inspector.onUpdate.mock.calls]).toEqual(['equipment', 'sword', []])
    await inspector.choose(section, kind, 'Quest item (counted)')
    expect(saved(inspector.updated())).toEqual(['custom', undefined])
    expect(inspector.value(section, 'Item ID')).toBe('')
  })
})
