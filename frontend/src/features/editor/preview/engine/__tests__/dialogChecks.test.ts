import { describe, expect, it } from 'vitest'
import type { DialogChoice, DialogItem, DialogRequest } from '../../../model/dialog'
import { tryExchange } from '../dialogChecks'
import { PlayerState } from '../PlayerState'

function attempt(choice: Partial<DialogChoice>, { rupees = 0, owned = [] as string[], reached = [] as number[] } = {}) {
  const state = new PlayerState()
  state.inventory.rupees = rupees
  for (const id of owned) state.inventory.ownedItems.add(id)
  const success = tryExchange({ id: 'x', label: 'Go', ...choice }, { state, scopeId: 7, items: [{ id: 'bottle' }], reachedCheckpoints: new Set(reached) }) !== null
  return { success, rupees: state.inventory.rupees, owned: [...state.inventory.ownedItems] }
}

it.each<[string, Partial<DialogChoice>, Parameters<typeof attempt>[1], boolean, number]>([
  ['nothing', {}, {}, true, 0],
  ['exact funds', { cost: 10 }, { rupees: 10 }, true, 0],
  ['short funds', { cost: 10 }, { rupees: 9 }, false, 9],
  ['a minimum without cost', { requires: { minRupees: 10 } }, { rupees: 10 }, true, 10],
  ['a missed minimum', { requires: { minRupees: 10 } }, { rupees: 9 }, false, 9],
  ['a minimum above the cost', { cost: 5, requires: { minRupees: 20 } }, { rupees: 20 }, true, 15],
  ['a cost that is covered, but not the minimum', { cost: 5, requires: { minRupees: 20 } }, { rupees: 19 }, false, 19],
  ['a cost above the minimum', { cost: 20, requires: { minRupees: 5 } }, { rupees: 19 }, false, 19],
  ['a missing item', { cost: 5, requires: { itemId: 'bottle' } }, { rupees: 9 }, false, 9],
  ['an item that the project does not have anymore', { requires: { itemId: 'old' } }, { owned: ['old'] }, false, 0],
  ['a checkpoint that was not reached', { cost: 5, requires: { checkpointId: 7 } }, { rupees: 9, reached: [8] }, false, 9],
  ['all together', { cost: 5, requires: { itemId: 'bottle', checkpointId: 7, minRupees: 6 } }, { rupees: 6, owned: ['bottle'], reached: [8, 7] }, true, 1],
  ['all but the item', { cost: 5, requires: { itemId: 'bottle', checkpointId: 7, minRupees: 6 } }, { rupees: 6, reached: [7] }, false, 6],
])('checks %s', (_name, choice, run, success, rupees) => {
  expect(attempt(choice, run)).toEqual({ success, rupees, owned: run?.owned ?? [] })
})

const ITEMS = [{ id: 'sword' }, { id: 'shield' }]
const herbs = (amount: number, action: DialogRequest['action'] = 'handover'): DialogRequest => ({ itemType: 'custom', itemId: 'herb', amount, action })
const equipment = (itemId: string): DialogItem => ({ itemType: 'equipment', itemId, amount: 1 })
const item = (itemType: string, amount = 1): DialogItem => ({ itemType, amount })

/** Has three herbs, two keys of this dungeon and one of another, 5 rupees, 4 of 6 half hearts, and the shield in the second slot. */
function trade(requests: DialogRequest[], rewards: DialogItem[] = [], choice: Partial<DialogChoice> = {}) {
  const state = new PlayerState()
  const { inventory } = state
  inventory.customItems.set('herb', 3)
  inventory.smallKeys = { 7: 2, 8: 1 }
  inventory.bossKeys = { 8: true }
  inventory.rupees = 5
  inventory.ownedItems.add('shield')
  inventory.equipment = [null, 'shield']
  state.takeDamage(2)
  const before = structuredClone(state)
  const success = tryExchange({ id: 'x', label: 'Go', requests, rewards, ...choice }, { state, scopeId: 7, items: ITEMS, reachedCheckpoints: new Set() }) !== null
  expect(state.inventory).toBe(inventory)
  if (!success) expect(structuredClone(state)).toEqual(before)
  return { success, state, inventory, before }
}

describe('TESS-467: exchanges', () => {
  it('only shows an item that is checked', () => {
    const { success, state, before } = trade([{ ...equipment('shield'), action: 'check' }, herbs(3, 'check'), { ...item('small_key', 2), action: 'check' }])
    expect(success).toBe(true)
    expect(structuredClone(state)).toEqual(before)
  })

  it('takes three herbs for a sword that goes into the free slot', () => {
    const { success, inventory } = trade([herbs(3)], [equipment('sword')])
    expect([success, inventory.customItems.get('herb'), inventory.equipment, [...inventory.ownedItems]]).toEqual([true, 0, ['sword', 'shield'], ['shield', 'sword']])
  })

  it('takes different costs together and adds up the same ones', () => {
    const { success, inventory } = trade([herbs(1), herbs(2), { ...item('small_key'), action: 'handover' }], [item('rupee', 2), item('heart', 2), item('boss_key')], { cost: 5 })
    expect([success, inventory.customItems.get('herb'), inventory.smallKeys, inventory.rupees, inventory.bossKeys]).toEqual([true, 0, { 7: 1, 8: 1 }, 2, { 7: true, 8: true }])
  })

  it('takes an equipped item out of its slot, also to give the same one back', () => {
    const given = trade([{ ...equipment('shield'), action: 'handover' }])
    expect([given.success, given.inventory.equipment, given.inventory.ownedItems.size]).toEqual([true, [null, null], 0])
    expect(trade([{ ...equipment('shield'), action: 'handover' }], [equipment('shield')]).success).toBe(true)
  })

  it('makes room for the hearts of a new container', () => {
    const { success, state } = trade([], [item('heart_container'), item('heart', 2)])
    expect([success, state.health]).toEqual([true, { currentHalfHearts: 8, maxHalfHearts: 8 }])
    expect(trade([], [item('heart_container')]).state.health).toEqual({ currentHalfHearts: 6, maxHalfHearts: 8 })
  })

  it.each<[string, DialogRequest[], DialogItem[]]>([
    ['too few of an item', [herbs(4)], []],
    ['costs that are covered only one by one', [herbs(2), herbs(2)], []],
    ['a cost after one that is covered', [herbs(1), { ...item('rupee', 6), action: 'handover' }], []],
    ['a boss key of another dungeon', [{ ...item('boss_key'), action: 'check' }], []],
    ['an item that the project does not have', [{ ...equipment('gone'), action: 'check' }], []],
    ['a reward that is already owned', [herbs(3)], [equipment('shield')]],
    ['the same unique reward twice', [herbs(3)], [equipment('sword'), equipment('sword')]],
    ['hearts that do not fit', [herbs(3)], [item('rupee'), item('heart', 3)]],
    ['rupees that do not fit', [herbs(3)], [item('rupee', 9995)]],
  ])('changes nothing for %s', (_name, requests, rewards) => {
    expect(trade(requests, rewards).success).toBe(false)
  })
})
