import { describe, expect, it } from 'vitest'
import { makeEvent, makeMap, makeKeyDoorType, makeObject } from '../../../__tests__/harness/fixtures'
import { createEngine } from './harness/createEngine'

/**
 * The player stands in the upper left corner. "a" is a door to the right, "b" a door below.
 * An item event is to the right instead when `event` is set. It opens the door "c".
 */
function setup({ requiredItem = 'small_key', consume = true, event }: { requiredItem?: string; consume?: boolean; event?: Record<string, unknown> }) {
  const remote = makeObject('c', 'door', 4, 3)
  remote.properties.listener = { triggerId: 'go', targetStateId: 'open' }
  const doors = event ? [remote] : [makeObject('a', 'door', 1, 0), makeObject('b', 'door', 0, 1)]
  const game = createEngine({
    map: makeMap(1, 'Test', { mapGroupId: 7, objects: doors }),
    objectTypes: [makeKeyDoorType('door', requiredItem, consume)],
    events: event ? [makeEvent(1, 1, 0, { type: 'trigger', properties: { interaction: { type: 'item', triggerId: 'go', ...event } } })] : [],
  })
  return {
    ...game,
    act: (direction: 'right' | 'down') => {
      game.player.direction = direction
      game.tap('k')
      game.advance(0.02)
    },
    isOpen: (id: string) => game.find(id).properties.currentState === 'open',
  }
}

const NOT_OWNED = ['map', 'compass', 'custom', 'mystery', '']

describe('doors', () => {
  it.each(NOT_OWNED)('stay closed when they need "%s"', (requiredItem) => {
    const { act, isOpen } = setup({ requiredItem })
    act('right')
    expect(isOpen('a')).toBe(false)
  })

  it('open only with a small key', () => {
    const { act, isOpen, state } = setup({})
    act('right')
    expect(isOpen('a')).toBe(false)
    state.addSmallKey(7)
    act('right')
    expect(isOpen('a')).toBe(true)
    expect(state.inventory.smallKeys[7]).toBe(0)
  })
})

describe('TESS-554: requirements without an ID', () => {
  it.each(['equipment', 'custom'])('"%s" is never met', (kind) => {
    for (const options of [{ requiredItem: kind }, { event: { itemType: kind } }]) {
      const { act, find, state } = setup(options)
      // The ID that the preview made up before.
      state.inventory.ownedItems.add('equipment')
      state.inventory.customItems.set('custom', 1)
      act('right')
      expect(find('event' in options ? 'c' : 'a').properties.currentState).not.toBe('open')
    }
  })
})

describe('item events', () => {
  it.each(NOT_OWNED)('fire nothing when they need "%s"', (itemType) => {
    const { act, isOpen } = setup({ event: { itemType } })
    act('right')
    expect(isOpen('c')).toBe(false)
  })

  it('fire only with enough small keys', () => {
    const { act, isOpen, state } = setup({ event: { itemType: 'small_key', amount: 2 } })
    state.addSmallKey(7)
    act('right')
    expect(isOpen('c')).toBe(false)
    state.addSmallKey(7)
    act('right')
    expect(isOpen('c')).toBe(true)
  })
})

describe('consuming', () => {
  it.each([[true, false], [false, true]])('a boss key opens a second door in the group: consume %s, opens %s', (consume, opensSecond) => {
    const { act, isOpen, state } = setup({ requiredItem: 'boss_key', consume })
    state.inventory.bossKeys[7] = true
    act('right')
    act('down')
    expect([isOpen('a'), isOpen('b')]).toEqual([true, opensSecond])
  })

  it.each([
    ['sword', true, true, null],
    ['sword', false, true, 'sword'],
    ['bow', true, false, 'sword'],
  ])('an event that needs the equipment "%s", consume %s', (itemId, consume, fires, left) => {
    const { act, isOpen, state } = setup({ event: { itemType: 'equipment', itemId, consume } })
    state.inventory.ownedItems.add('sword')
    state.inventory.equipment[0] = 'sword'
    act('right')
    expect(isOpen('c')).toBe(fires)
    expect(state.inventory.equipment[0]).toBe(left)
  })
})
