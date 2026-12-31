// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeEvent, makeObject, makeObjectType, withRules } from '../../../__tests__/harness/fixtures'
import { emptyEquipment } from '../../../model/equipment'
import type { MapEvent, ObjectInstanceProperties, ObjectType } from '../../../model/types'
import { createEngine, groupMap, TILE } from './harness/createEngine'

const FRAME = 0.02
const STATES = ['closed', 'lifting', 'open']
const base = makeObjectType('chest', 'chest', 0)
/** It opens in two steps, and the action key also closes it again. */
const chest: ObjectType = {
  ...base,
  config: {
    ...base.config, isStateful: true,
    stateDefs: STATES.map((id) => ({ id, name: id, sprite: { tileIndex: 0 }, collision: 'solid' })),
    stateTransitions: withRules([
      { id: 'a', fromStateId: 'closed', toStateId: 'lifting', condition: 'on_interact' },
      { id: 'b', fromStateId: 'lifting', toStateId: 'open', condition: 'on_interact' },
      { id: 'c', fromStateId: 'open', toStateId: 'closed', condition: 'on_interact' },
    ]),
  },
}
const GEM = { type: 'collect' as const, lootType: 'equipment', itemId: 'gem' }
const FOUND = { text: 'A gem!', activation: 'on_trigger', listener: { triggerId: 'loot' } }

/** The chest is at 2,1. The player stands in front of it and looks at it. The map to the east is empty. */
function setup(properties: Partial<ObjectInstanceProperties> = {}, message: Record<string, unknown> = FOUND, others: MapEvent[] = [], type = 'chest') {
  const object = makeObject('chest', type, 2, 1)
  object.properties = { ...object.properties, interaction: GEM, emitter: { triggerId: 'loot', condition: 'on_collected' }, ...properties }
  const maps = [groupMap(1, 0, 0, { objects: [object] }), groupMap(2, 1, 0)]
  const game = createEngine({
    map: maps[0], maps, events: [makeEvent(1, 4, 3, { type: 'message', properties: message }), ...others],
    objectTypes: [chest, makeObjectType('plain', 'plain', 0)],
    equipment: { ...emptyEquipment, items: [{ id: 'gem', name: 'Gem', icon: null, actionSetId: null }] },
  })
  const { engine, player, find, tap, advance } = game
  const face = () => { player.setPosition(TILE, TILE); player.direction = 'right' }
  face()
  return {
    ...game,
    act: (seconds = FRAME) => { tap('k'); advance(seconds) },
    state: () => find('chest').properties.currentState ?? 'closed',
    text: () => {
      const { view } = engine['dialogue']
      return view && (view.type === 'text' ? view.lines : view.lines.map(({ text }) => text)).join(' ')
    },
    /** Goes to the other map and back in front of the chest. */
    async leaveAndReturn() {
      for (const [x, key] of [[4 * TILE, 'd'], [0, 'a']] as const) {
        player.setPosition(x, 2 * TILE)
        game.press(key)
        advance(FRAME)
        await game.settle()
        game.release(key)
        advance(1)
      }
      expect(game.mapId()).toBe(1)
      face()
    },
  }
}

describe('TESS-464: a chest with a dialog', () => {
  it('gives its loot, shows one dialog and finishes its animation after it', () => {
    const { act, advance, state, text } = setup()
    act()
    expect([text(), state()]).toEqual(['A gem!', 'lifting'])
    advance(5)
    expect(state()).toBe('lifting')
    act()
    expect([text(), state()]).toEqual([null, 'lifting'])
    advance(1)
    expect([text(), state()]).toEqual([null, 'open'])
  })

  it('does neither again when it is closed and opened', () => {
    const { act, find, state, text } = setup()
    act()
    act(1)
    const states = [state()]
    for (let times = 0; times < 3; times += 1) {
      act(1)
      states.push(state())
      expect([text(), find('chest').properties.interaction]).toEqual([null, null])
    }
    // Each run ends before a state that it already had.
    expect(states).toEqual(['open', 'lifting', 'closed', 'open'])
  })

  it('has the loot before the first choice', () => {
    const { act, text } = setup({}, { ...FOUND, dialog: {
      entryId: 'a', nodes: [
        { id: 'a', text: 'Look!', choices: [{ id: 'show', label: 'Show the gem', requests: [{ itemType: 'equipment', itemId: 'gem', amount: 1, action: 'check' }], nextId: 'yes', failureId: 'no' }] },
        { id: 'yes', text: 'Shiny' }, { id: 'no', text: 'What gem?' },
      ],
    } })
    act()
    expect(text()).toBe('Look!')
    act()
    act()
    expect(text()).toBe('Shiny')
  })

  it.each<[string, Partial<ObjectInstanceProperties>]>([
    ['is already open and empty', { initialStateId: 'open', interaction: null }],
    ['was opened by something else', { listener: { triggerId: 'lever', targetStateId: 'open' } }],
  ])('says nothing when it %s', (_name, properties) => {
    const { act, advance, engine, text } = setup(properties)
    if (properties.listener) engine['fireTrigger']('lever')
    else act()
    advance(1)
    expect(text()).toBeNull()
  })

  it('is not confused by other signals and messages', () => {
    const { act, engine, text } = setup({}, FOUND, [makeEvent(2, 4, 2, { type: 'message', properties: { ...FOUND, text: 'Other', listener: { triggerId: 'other' } } })])
    engine['fireTrigger']('unknown')
    expect(text()).toBeNull()
    act()
    expect(text()).toBe('A gem!')
    act(1)
    expect(text()).toBeNull()
  })

  it('finishes an interrupted opening without another dialog, and stays empty', async () => {
    const { act, find, leaveAndReturn, state, text } = setup()
    act()
    act(0)
    expect(state()).toBe('lifting')
    await leaveAndReturn()
    expect([state(), text()]).toEqual(['open', null])
    act(1)
    expect([text(), find('chest').properties.interaction]).toEqual([null, null])
  })

  it.each([
    ['again after a reset', {}, 'A gem!'],
    ['only once with a one-time message', { oneTime: true }, null],
    ['again with a one-time message that resets, too', { oneTime: true, resetBehavior: 'on_room_exit' }, 'A gem!'],
  ])('shows the dialog %s', async (_name, message, expected) => {
    const { act, leaveAndReturn, state, text } = setup({ resetBehavior: 'on_room_exit' }, { ...FOUND, ...message })
    act()
    act(1)
    await leaveAndReturn()
    expect(state()).toBe('closed')
    act()
    expect(text()).toBe(expected)
  })

  it('works for loot without states, which disappears', () => {
    const { act, engine, text } = setup({}, FOUND, [], 'plain')
    act()
    expect([text(), engine['map'].objects]).toEqual(['A gem!', []])
  })
})
