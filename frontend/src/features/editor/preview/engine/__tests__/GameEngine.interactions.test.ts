// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeEvent, makeMap, makeObject, makeObjectType, withRules } from '../../../__tests__/harness/fixtures'
import type { EventType, MapObject, ObjectStateTransitionCondition, ObjectType, TransitionRule } from '../../../model/types'
import { createEngine } from './harness/createEngine'

const FRAME = 0.02
const plain = makeObjectType('sign', 'sign', 0)
const solid: ObjectType = { ...makeObjectType('gate', 'gate', 0), config: { ...plain.config, defaultSolid: true } }

function stateful(id: string, condition: ObjectStateTransitionCondition, requirement?: TransitionRule['requirement'], collision: 'solid' | 'passable' = 'passable', lastCollision = collision): ObjectType {
  return {
    ...makeObjectType(id, id, 0),
    config: {
      ...plain.config,
      isStateful: true,
      stateDefs: ['off', 'on'].map((name) => ({ id: name, name, sprite: { tileIndex: 0 }, collision: name === 'on' ? lastCollision : collision })),
      stateTransitions: withRules([{ id: 't', fromStateId: 'off', toStateId: 'on', condition, requirement }]),
    },
  }
}

const KEY = { item: 'small_key', consume: true }
const TYPES = [
  plain, solid, stateful('lever', 'on_interact'), stateful('lock', 'on_interact', KEY), stateful('lamp', 'on_trigger'),
  stateful('barrier', 'on_trigger', undefined, 'passable', 'solid'),
  stateful('fuse', 'on_trigger', KEY), stateful('button', 'on_pushed', undefined, 'solid'), stateful('stiffButton', 'on_pushed', KEY, 'solid'),
]

function object(id: string, type: string, x: number, properties: Record<string, unknown> = {}, y = 0): MapObject {
  const base = makeObject(id, type, x, y)
  return { ...base, properties: { ...base.properties, ...properties } }
}

/** The player stands in the upper left corner and looks at the cell 1,0. Events are in this cell, the last one on top. */
function setup(objects: MapObject[], events: Array<Record<string, unknown>> = []) {
  const game = createEngine({
    map: makeMap(1, 'Test', { mapGroupId: 7, objects }), objectTypes: TYPES,
    events: events.map((properties, index) => makeEvent(index + 1, 1, 0, { properties })),
  })
  game.player.direction = 'right'
  const log: string[] = []
  const original = game.engine['fireTrigger'].bind(game.engine)
  vi.spyOn(game.engine as unknown as { fireTrigger: typeof original }, 'fireTrigger').mockImplementation((id, chain) => {
    if (id) log.push(id)
    original(id, chain)
  })
  return {
    ...game,
    act: () => { game.tap('k'); game.advance(FRAME) },
    fire: (id: string) => game.engine['fireTrigger'](id),
    sent: () => log,
    state: (id: string) => game.find(id).properties.currentState,
    isSolid: (x: number, y = 0) => game.engine['objectCollision'].isSolid(x, y),
  }
}

const triggerEvent = (triggerId?: string, properties: Record<string, unknown> = {}) => ({ interaction: { type: 'trigger', triggerId }, ...properties })

describe('TESS-424: events that can no longer be placed', () => {
  const use = (type: EventType, properties: Record<string, unknown>) => {
    const game = createEngine({
      map: makeMap(1, 'Test', { mapGroupId: 7, objects: [object('lamp', 'lamp', 3, { listener: { triggerId: 'light' } })] }), objectTypes: TYPES,
      events: [makeEvent(1, 1, 0, { type, properties })],
    })
    game.player.direction = 'right'
    return { ...game, act: () => { game.tap('k'); game.advance(1); return game.find('lamp').properties.currentState } }
  }

  it.each<EventType>(['door', 'item', 'npc', 'custom'])('a saved "%s" event still uses up its item and sends its trigger', (type) => {
    const { act, engine, state } = use(type, { interaction: { type: 'item', itemType: 'small_key', amount: 1, consume: true, triggerId: 'light' } })
    expect(act()).toBeNull()
    engine['playerState'].addSmallKey(7)
    expect(act()).toBe('on')
    expect(state.inventory.smallKeys).toEqual({ 7: 0 })
  })

  it.each<EventType>(['door', 'item', 'npc', 'custom'])('a saved "%s" event still sends its trigger without an item', (type) => {
    const { act } = use(type, triggerEvent('light'))
    expect(act()).toBe('on')
  })
})

describe('the target of an action', () => {
  it('is the topmost object that can be used', () => {
    const { act, sent } = setup([
      object('low', 'sign', 1, { interaction: { type: 'trigger', triggerId: 'low' } }),
      object('high', 'sign', 1, { interaction: { type: 'trigger', triggerId: 'high' } }),
      object('plain', 'sign', 1), object('lamp', 'lamp', 1), object('touch', 'sign', 1, { emitter: { triggerId: 'touch', condition: 'on_touched' } }),
    ])
    act()
    expect(sent()).toEqual(['high'])
  })

  it('is the topmost event when there is no such object', () => {
    const { act, sent } = setup([object('plain', 'sign', 1)], [triggerEvent('low'), triggerEvent('high')])
    act()
    act()
    expect(sent()).toEqual(['high', 'high'])
  })

  it.each([['nothing', []], ['an event without an interaction', [triggerEvent('covered'), {}]], ['an event with another interaction', [{ interaction: { type: 'warp', triggerId: 'a' } }]]])('is missing with %s', (_name, events) => {
    const { act, sent } = setup([], events)
    act()
    expect(sent()).toEqual([])
  })

  it('is the event below a used object only if the object does nothing', () => {
    const below = [triggerEvent('event')]
    const used = setup([object('a', 'lever', 1)], below)
    used.act()
    expect([used.state('a'), used.sent()]).toEqual(['on', []])
    used.act()
    expect(used.sent()).toEqual(['event'])

    const locked = setup([object('a', 'lock', 1)], below)
    locked.act()
    expect([locked.state('a'), locked.sent()]).toEqual([null, []])

    const sender = setup([object('a', 'lever', 1, { currentState: 'on', emitter: { triggerId: 'own', condition: 'on_interact' } })], below)
    sender.act()
    expect(sender.sent()).toEqual(['own'])
  })

  it('sends nothing while it is locked, and its state change once after that', () => {
    const { act, engine, sent, state } = setup([object('a', 'lock', 1, { emitter: { triggerId: 'changed', condition: 'on_state_change' } })])
    act()
    expect([state('a'), sent()]).toEqual([null, []])
    engine['playerState'].addSmallKey(7)
    act()
    act()
    expect([state('a'), sent()]).toEqual(['on', ['changed']])
  })
})

describe('events', () => {
  it.each([
    ['their own trigger', triggerEvent('own', { firesTriggerId: 'old' }), ['own']],
    ['the older trigger', triggerEvent(undefined, { firesTriggerId: 'old' }), ['old']],
    ['no trigger', triggerEvent(), []],
    ['nothing without the item', { interaction: { type: 'item', itemType: 'rupee', triggerId: 'own' } }, []],
  ])('send %s', (_name, properties, expected) => {
    const { act, sent } = setup([], [properties])
    act()
    expect(sent()).toEqual(expected)
  })

  it('use up an item once per action and need it again', () => {
    const { act, sent, engine } = setup([], [{ interaction: { type: 'item', itemType: 'rupee', amount: 2 }, firesTriggerId: 'old' }])
    engine['playerState'].addRupees(5)
    act()
    act()
    act()
    expect(sent()).toEqual(['old', 'old'])
    expect(engine['playerState'].inventory.rupees).toBe(1)
  })
})

describe('interactions of objects', () => {
  it('toggle the state before the trigger is sent, every time', () => {
    const { act, sent, state } = setup([
      object('a', 'sign', 1, { interaction: { type: 'toggle_state', targetState: 'used', triggerId: 'go' }, listener: { triggerId: 'go', targetStateId: 'x' } }),
    ])
    act()
    act()
    expect([state('a'), sent()]).toEqual(['used', ['go', 'go']])
  })

  it.each([
    ['the older trigger first', { targetState: 'used', triggerId: 'go' }, { firesTriggerId: 'old' }, ['old']],
    ['nothing without a target state', { triggerId: 'go' }, { firesTriggerId: 'old' }, []],
  ])('toggle a state and send %s', (_name, interaction, properties, expected) => {
    const { act, sent } = setup([object('a', 'sign', 1, { interaction: { type: 'toggle_state', ...interaction }, ...properties })])
    act()
    expect(sent()).toEqual(expected)
  })

  it('collect the object, send its trigger and then the one of the action', () => {
    const { act, engine, sent } = setup([object('a', 'sign', 1, {
      interaction: { type: 'collect', lootType: 'rupee', triggerId: 'collected' }, emitter: { triggerId: 'used', condition: 'on_interact' },
    })])
    act()
    expect([engine['map'].objects, engine['playerState'].inventory.rupees, sent()]).toEqual([[], 1, ['collected', 'used']])
  })
})

describe('TESS-344: chests', () => {
  const loot = { interaction: { type: 'collect', lootType: 'small_key', lootAmount: 1, triggerId: 'looted' } }
  const keys = (game: ReturnType<typeof setup>) => game.engine['playerState'].inventory.smallKeys[7] ?? 0
  const showsKey = (game: ReturnType<typeof setup>) => game.hud().findText('1') !== null

  it('TESS-518: walking over passable chests leaves them available to open', () => {
    const game = setup([object('east', 'lever', 1, loot), object('south', 'lever', 0, loot, 1)])
    game.press('d')
    game.advance(0.3)
    game.release('d')
    expect(game.player.tileX).toBeGreaterThan(0)
    expect(keys(game)).toBe(0)
    game.press('a')
    game.advance(0.3)
    game.release('a')
    game.player.direction = 'right'
    game.act()
    game.player.direction = 'down'
    game.act()
    expect([game.state('east'), game.state('south'), keys(game)]).toEqual(['on', 'on', 2])
  })

  it('give their key when they open, and the key opens a door', () => {
    const game = setup([object('chest', 'lever', 1, loot), object('door', 'lock', 0, {}, 1)])
    expect(showsKey(game)).toBe(false)
    game.act()
    expect([game.state('chest'), keys(game), game.sent()]).toEqual(['on', 1, ['looted']])
    expect(showsKey(game)).toBe(true)

    game.player.direction = 'down'
    game.act()
    expect([game.state('door'), keys(game)]).toEqual(['on', 0])
    expect(game.find('chest')).toBeDefined()
  })

  it('give nothing again, neither when used nor when touched', () => {
    const game = setup([object('chest', 'lever', 1, loot)])
    game.act()
    game.act()
    game.press('d')
    game.advance(0.5)
    game.release('d')
    expect(game.player.tileX).toBeGreaterThan(0)
    expect([keys(game), game.find('chest').properties.currentState]).toEqual([1, 'on'])
  })

  it('give nothing while they are locked', () => {
    const game = setup([object('chest', 'lock', 1, { ...loot, interaction: { ...loot.interaction, lootType: 'rupee' } })])
    game.act()
    expect([game.state('chest'), game.engine['playerState'].inventory.rupees, game.sent()]).toEqual([null, 0, []])
    game.engine['playerState'].addSmallKey(7)
    game.act()
    expect([game.state('chest'), game.engine['playerState'].inventory.rupees, keys(game)]).toEqual(['on', 1, 0])
  })

  it('are different from loose items, which disappear', () => {
    const game = setup([object('key', 'sign', 1, loot)])
    game.act()
    expect([game.engine['map'].objects, keys(game)]).toEqual([[], 1])
  })
})

describe('listeners', () => {
  it('react in the order of the map, and each one with everything that follows from it', () => {
    const relay = (id: string, hears: string, sends: string) =>
      object(id, 'lamp', 3, { listener: { triggerId: hears }, emitter: { triggerId: sends, condition: 'on_state_change' } })
    const { fire, sent } = setup([relay('a', 'go', 'a done'), relay('b', 'a done', 'b done'), relay('c', 'go', 'c done')])
    fire('go')
    expect(sent()).toEqual(['go', 'a done', 'b done', 'c done'])
  })

  it('do nothing for a trigger that nobody hears, and without an ID', () => {
    const { fire, state } = setup([object('a', 'lamp', 3, { listener: { triggerId: '' } }), object('b', 'lamp', 3, { listener: { triggerId: 'go' } })])
    fire('other')
    fire('')
    expect([state('a'), state('b')]).toEqual([null, null])
  })

  it('stay closed without the required item, without the reaction of older objects', () => {
    const { engine, find, fire, state } = setup([object('a', 'fuse', 3, { listener: { triggerId: 'go' }, visible: false })])
    fire('go')
    expect([state('a'), find('a').properties.visible]).toEqual([null, false])
    engine['playerState'].addSmallKey(7)
    fire('go')
    expect([state('a'), find('a').properties.visible]).toEqual(['on', false])
  })

  it('react like older objects when no transition follows', () => {
    const { find, fire } = setup([object('a', 'lamp', 3, { listener: { triggerId: 'go' }, currentState: 'on', visible: false })])
    fire('go')
    expect(find('a').properties).toMatchObject({ currentState: 'on', visible: true, solidOverride: false })
  })

  it.each([['with a target state', 'on'], ['through a transition', undefined]])('change the collision before they send their trigger: %s', (_name, targetStateId) => {
    const { engine, fire, isSolid } = setup([
      object('a', 'barrier', 3, { listener: { triggerId: 'go', targetStateId }, emitter: { triggerId: 'changed', condition: 'on_state_change' } }),
    ])
    const solidAtSending: Array<[string | null | undefined, boolean]> = []
    const send = engine['fireTrigger'].bind(engine)
    engine['fireTrigger'] = (id, chain) => { solidAtSending.push([id, isSolid(3)]); send(id, chain) }
    fire('go')
    expect(solidAtSending).toEqual([['go', false], ['changed', true]])
  })

  it('without states ignore the target state and react like older objects', () => {
    const { find, fire, isSolid } = setup([object('a', 'gate', 3, { listener: { triggerId: 'go', targetStateId: 'on' } })])
    expect(isSolid(3)).toBe(true)
    fire('go')
    expect(find('a').properties).toMatchObject({ currentState: null, solidOverride: false })
    expect(isSolid(3)).toBe(false)
  })

  it('have priority over the older property of the same object', () => {
    const { find, fire } = setup([object('a', 'lamp', 3, { listener: { triggerId: 'go', targetStateId: 'on' }, respondsToTriggerId: 'go', visible: false })])
    fire('go')
    expect(find('a').properties).toMatchObject({ currentState: 'on', visible: false, solidOverride: null })
  })
})

describe('older objects', () => {
  it('take the state of their interaction and stop being solid', () => {
    const { find, fire, isSolid } = setup([object('a', 'gate', 3, { respondsToTriggerId: 'go', interaction: { type: 'toggle_state', targetState: 'open' } })])
    fire('go')
    expect(find('a').properties).toMatchObject({ currentState: 'open', solidOverride: false })
    expect(isSolid(3)).toBe(false)
  })

  it('appear with an animation of 0.4 s', () => {
    const { advance, engine, fire } = setup([object('a', 'button', 3, { respondsToTriggerId: 'go', visible: false })])
    const isSolid = () => engine['objectCollision'].isSolid(3, 0)
    fire('go')
    expect([engine['spawnAnimations'].length, isSolid()]).toEqual([1, false])
    fire('go')
    advance(0.38)
    expect([engine['spawnAnimations'].length, isSolid()]).toEqual([1, false])
    advance(0.04)
    expect([engine['spawnAnimations'].length, isSolid()]).toEqual([0, true])
  })
})

describe('pushed objects', () => {
  const crate = (type: string, properties: Record<string, unknown>) => object('a', type, 1, { movement: { pattern: 'push_once' }, ...properties })
  const push = (objects: MapObject[]) => {
    const game = setup(objects)
    game.press('d')
    game.advance(FRAME)
    game.release('d')
    expect(game.engine['activeSlide']).not.toBeNull()
    game.advance(0.16)
    return game
  }

  it.each([
    ['their emitter first', { emitter: { triggerId: 'new', condition: 'on_pushed' }, firesTriggerId: 'old', interaction: { type: 'trigger', triggerId: 'oldest' } }, ['new']],
    ['the older property instead of an empty emitter', { emitter: { triggerId: '', condition: 'on_pushed' }, firesTriggerId: 'old', interaction: { type: 'trigger', triggerId: 'oldest' } }, ['old']],
    // The first one is from touching the object at the start of the push.
    ['the trigger of their interaction last', { emitter: { triggerId: 'new', condition: 'on_touched' }, interaction: { type: 'trigger', triggerId: 'oldest' } }, ['new', 'oldest']],
  ])('send %s', (_name, properties, expected) => {
    expect(push([crate('gate', properties)]).sent()).toEqual(expected)
  })

  it('change their state before the trigger, and arrive before both', () => {
    const { isSolid, sent, state } = push([
      crate('button', { firesTriggerId: 'pushed', emitter: { triggerId: 'changed', condition: 'on_state_change' } }),
    ])
    expect([state('a'), sent(), isSolid(1), isSolid(2)]).toEqual(['on', ['changed', 'pushed'], false, true])
  })

  it('send nothing without the required item', () => {
    const { find, sent, state } = push([crate('stiffButton', { firesTriggerId: 'pushed' })])
    expect([state('a'), sent(), find('a').x]).toEqual([null, [], 2])
  })
})
