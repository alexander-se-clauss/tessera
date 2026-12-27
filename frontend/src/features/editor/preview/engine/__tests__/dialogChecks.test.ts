import { expect, it } from 'vitest'
import type { DialogChoice } from '../../../model/dialog'
import { tryChoice } from '../dialogChecks'
import { PlayerState } from '../PlayerState'

function attempt(choice: Partial<DialogChoice>, { rupees = 0, owned = [] as string[], reached = [] as number[] } = {}) {
  const state = new PlayerState()
  state.inventory.rupees = rupees
  for (const id of owned) state.inventory.ownedItems.add(id)
  const success = tryChoice({ id: 'x', label: 'Go', ...choice }, { state, items: [{ id: 'bottle' }], reachedCheckpoints: new Set(reached) })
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
