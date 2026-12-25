import { describe, expect, it } from 'vitest'
import type { Equipment, Loadout } from '../../../model/equipment'
import type { ActionSet } from '../../../model/itemActions'
import { applyLoadout, assignItem, pickUpItem, removeItem, slotAction } from '../equipmentSlots'
import { PlayerState } from '../PlayerState'

const actionSet = (id: string): ActionSet => ({ id, name: id, behavior: { type: 'directional_contact', contactTag: 'blade', damage: 1, contactAreas: {} } })
const EQUIPMENT: Pick<Equipment, 'items' | 'actionSets'> = {
  items: [
    { id: 'i1', name: 'Sword', icon: null, actionSetId: 'slash' },
    { id: 'i2', name: 'Hammer', icon: null, actionSetId: 'smash' },
    { id: 'i3', name: 'Charm', icon: null, actionSetId: null },
    { id: 'i4', name: 'Broken', icon: null, actionSetId: 'deleted' },
  ],
  actionSets: [actionSet('slash'), actionSet('smash')],
}

function inventory(loadout: Partial<Loadout> = {}) {
  const { inventory: state } = new PlayerState()
  applyLoadout(state, EQUIPMENT, { actionBindings: [], ownedItemIds: [], startingSlots: [null, null], ...loadout })
  return state
}
const both = () => inventory({ ownedItemIds: ['i1', 'i2', 'i3'], startingSlots: ['i1', 'i2'] })

describe('the start', () => {
  it('has nothing without settings', () => {
    const { inventory: state } = new PlayerState()
    applyLoadout(state, EQUIPMENT, undefined)
    expect([...state.ownedItems, ...state.equipment]).toEqual([null, null])
  })

  it('leaves out deleted items, and slots with items that are not owned or are used twice', () => {
    const state = inventory({ ownedItemIds: ['gone', 'i1'], startingSlots: ['gone', 'i2'] })
    expect([[...state.ownedItems], state.equipment]).toEqual([['i1'], [null, null]])
    expect(inventory({ ownedItemIds: ['i1'], startingSlots: ['i1', 'i1'] }).equipment).toEqual(['i1', null])
  })
})

describe('assigning', () => {
  it('replaces a slot and keeps the replaced item', () => {
    const state = both()
    assignItem(state, 0, 'i3')
    expect(state.equipment).toEqual(['i3', 'i2'])
    expect(state.ownedItems.has('i1')).toBe(true)
  })

  it('swaps both slots', () => {
    const state = both()
    assignItem(state, 0, 'i2')
    expect(state.equipment).toEqual(['i2', 'i1'])
  })

  it('moves an item to the empty slot, and clears the slot with the same item', () => {
    const state = inventory({ ownedItemIds: ['i1'], startingSlots: ['i1', null] })
    assignItem(state, 1, 'i1')
    expect(state.equipment).toEqual([null, 'i1'])
    assignItem(state, 1, 'i1')
    expect(state.equipment).toEqual([null, null])
  })

  it('ignores items that are not owned', () => {
    const state = both()
    assignItem(state, 0, 'i4')
    expect(state.equipment).toEqual(['i1', 'i2'])
  })
})

it('puts a new item into the first empty slot, but replaces none', () => {
  const state = inventory()
  for (const id of ['i1', 'i1', 'i2', 'i3']) pickUpItem(state, id)
  expect([[...state.ownedItems], state.equipment]).toEqual([['i1', 'i2', 'i3'], ['i1', 'i2']])
})

it('removes only the used item, which can be picked up again', () => {
  const state = both()
  removeItem(state, 'i1')
  expect([[...state.ownedItems], state.equipment]).toEqual([['i2', 'i3'], [null, 'i2']])
  pickUpItem(state, 'i1')
  expect(state.equipment).toEqual(['i1', 'i2'])
})

it('resolves the action set of a slot', () => {
  const state = both()
  expect([slotAction(state, EQUIPMENT, 0), slotAction(state, EQUIPMENT, 1)].map((action) => action?.actionSet.id)).toEqual(['slash', 'smash'])
})

it.each([
  ['an empty slot', [null, null]],
  ['an item without an action', ['i3', null]],
  ['a deleted action set', ['i4', null]],
  ['an item that the project does not define', ['gone', null]],
  ['an item that is not owned', ['i2', null]],
] as const)('resolves nothing for %s', (_case, equipment) => {
  const state = inventory({ ownedItemIds: ['i1', 'i3', 'i4'] })
  state.ownedItems.add('gone')
  state.equipment = [...equipment]
  expect(slotAction(state, EQUIPMENT, 0)).toBeNull()
})
