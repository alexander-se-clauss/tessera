import { describe, expect, it } from 'vitest'
import type { Item } from '../../../model/equipment'
import { pickUpItem, removeItem } from '../equipmentSlots'
import { ItemMenu } from '../ItemMenu'
import { PlayerState } from '../PlayerState'

const items = (count: number): Item[] => Array.from({ length: count }, (_, index) => ({ id: `i${index}`, name: `Item ${index}`, icon: null, actionSetId: null }))

function setup(defined: Item[], owned = defined.map(({ id }) => id)) {
  const state = new PlayerState()
  state.inventory.ownedItems = new Set(owned)
  const menu = new ItemMenu(state, defined)
  return { state, menu, slots: () => menu.slots.map((item) => item?.name ?? null), selected: () => menu.entries[menu.selectedIndex]?.name }
}

describe('the selection', () => {
  it.each<[string, number, Parameters<ItemMenu['move']>[0][], string]>([
    ['goes to the sides', 20, ['right', 'right', 'left'], 'Item 1'],
    ['goes to the next row at the end of a row', 20, Array(8).fill('right'), 'Item 8'],
    ['goes around the end', 20, ['left'], 'Item 19'],
    ['goes down and up by one row', 20, ['right', 'down', 'down', 'up'], 'Item 9'],
    ['ends in a shorter last row at its last item', 10, ['left', 'up', 'right', 'right', 'right', 'down'], 'Item 9'],
    ['stays in the first row', 10, ['right', 'up'], 'Item 1'],
    ['stays in the last row', 10, ['down', 'down'], 'Item 8'],
    ['stays with one item', 1, ['down', 'right', 'up', 'left'], 'Item 0'],
  ])('%s', (_name, count, moves, expected) => {
    const { menu, selected } = setup(items(count))
    for (const direction of moves) menu.move(direction)
    expect(selected()).toBe(expected)
  })

  it('starts at the first item again after the selected one was used up', () => {
    const { menu, state, selected, slots } = setup(items(3))
    menu.move('right')
    menu.assign(0)
    removeItem(state.inventory, 'i1')
    expect([selected(), slots()]).toEqual(['Item 0', [null, null]])
  })
})

it('has nothing to select or to assign before the player owns an item of the project', () => {
  const { menu, slots, state } = setup(items(2), [])
  menu.move('right')
  menu.assign(0)
  expect([menu.isDemo, menu.entries, slots(), state.inventory.equipment]).toEqual([false, [], [null, null], [null, null]])
})

describe('demo items', () => {
  it('fill, replace, swap and clear the slots without changing the inventory', () => {
    const { menu, slots, state } = setup([])
    const before = structuredClone(state.inventory)
    expect([menu.isDemo, slots()]).toEqual([true, [null, null]])
    menu.assign(0)
    expect(slots()).toEqual(['Bow', null])
    menu.move('right')
    menu.assign(0)
    expect(slots()).toEqual(['Bomb', null])
    menu.move('right')
    menu.assign(1)
    menu.assign(0)
    expect(slots()).toEqual(['Lantern', 'Bomb'])
    menu.assign(0)
    expect(slots()).toEqual([null, 'Bomb'])
    expect(state.inventory).toEqual(before)
  })

  it('disappear when the player picks up a real item', () => {
    const { menu, slots, state } = setup([])
    menu.assign(1)
    pickUpItem(state.inventory, 'old_sword')
    expect([menu.isDemo, menu.entries.map(({ name }) => name), slots()]).toEqual([false, ['old_sword'], ['old_sword', null]])
  })

  it('are not assigned in a new preview', () => {
    setup([]).menu.assign(0)
    expect(setup([]).slots()).toEqual([null, null])
  })
})
