import { expect, it } from 'vitest'
import { PlayerState } from '../PlayerState'
import { addInventoryItem, inventoryScopeId, tryUseInventoryItem } from '../inventory'

function inventory(mapGroupId: number | null = 7) {
  const state = new PlayerState()
  const scope = inventoryScopeId({ id: 12, mapGroupId })
  return {
    state,
    add: addInventoryItem.bind(null, state, scope),
    use: tryUseInventoryItem.bind(null, state, scope),
  }
}

it('normalizes currency, enforces its cap and only consumes affordable amounts', () => {
  const { state, add, use } = inventory()
  add(' Rubie ', 9998)
  add('RUPEES', 10)
  expect(state.inventory.rupees).toBe(9999)
  expect(use('rupee', 10000, true)).toBe(false)
  expect(use('rubie', 2, false)).toBe(true)
  expect(state.inventory.rupees).toBe(9999)
  expect(use('rupees', 2, true)).toBe(true)
  expect(state.inventory.rupees).toBe(9997)
})

it('heals in half hearts, caps healing and expands capacity with containers', () => {
  const { state, add } = inventory()
  state.takeDamage(4)
  add('heartpiece', -1)
  expect(state.health.currentHalfHearts).toBe(3)
  add('Heart-Piece', 8)
  expect(state.health.currentHalfHearts).toBe(6)
  state.takeDamage(2)
  add('heart container', 2)
  expect(state.health).toEqual({ currentHalfHearts: 8, maxHalfHearts: 10 })
})

it.each<[number | null, number]>([[7, 7], [0, 0], [null, -12]])('scopes keys for group %s', (group, scope) => {
  const { state, add, use } = inventory(group)
  add('dungeon key', 2)
  add('SmallKey', 0)
  expect(use('key', 4, true)).toBe(false)
  expect(use('small-key', 3, false)).toBe(true)
  expect(state.inventory.smallKeys).toEqual({ [scope]: 3 })
  expect(use('key', 2, true)).toBe(true)
  expect(state.inventory.smallKeys).toEqual({ [scope]: 1 })
  expect(use('bosskey', 1, false)).toBe(false)
  add('Boss Key', 1)
  expect(use('bosskey', 9, false)).toBe(true)
  expect(state.inventory.bossKeys).toEqual({ [scope]: true })
  expect(use('bosskey', 9, true)).toBe(true)
  expect(state.inventory.bossKeys).toEqual({ [scope]: false })
  expect(use('bosskey', 1, true)).toBe(false)
})

it('overwrites only slot zero and checks either slot', () => {
  const { state, add, use } = inventory()
  state.inventory.equipment[1] = 'bow'
  add('equipment', 1)
  expect(use('equipment', 1, false)).toBe(true)
  add('equipment', 1, 'axe')
  expect(use('equipment', 1, false)).toBe(false)
  expect(use('equipment', 1, false, 'bow')).toBe(true)
  expect(state.inventory.equipment).toEqual(['axe', 'bow'])
})

it('consumes one matching piece of equipment', () => {
  const { state, use } = inventory()
  state.inventory.equipment = ['bow', 'bow']
  expect(use('equipment', 1, true, 'axe')).toBe(false)
  expect(state.inventory.equipment).toEqual(['bow', 'bow'])
  expect(use('equipment', 1, true, 'bow')).toBe(true)
  expect(state.inventory.equipment).toEqual([null, 'bow'])
  expect(use('equipment', 1, true, 'bow')).toBe(true)
  expect(use('equipment', 1, true, 'bow')).toBe(false)
})

it('ignores unknown pickups', () => {
  const { state, add } = inventory()
  add(undefined, 1)
  add('mystery', 2)
  expect(state).toEqual(new PlayerState())
})

it.each(['map', 'compass', 'custom', 'heart', 'mystery', ''])('rejects the requirement "%s", also after a pickup', (itemType) => {
  const { add, use } = inventory()
  expect(use(itemType, 1, true)).toBe(false)
  add(itemType, 1)
  expect(use(itemType, 1, false)).toBe(false)
})
