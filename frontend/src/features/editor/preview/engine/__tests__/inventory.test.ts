import { describe, expect, it } from 'vitest'
import { PlayerState } from '../PlayerState'
import { canGrantItem, giveItems, grantItem, addInventoryItem, inventoryScopeId, tryUseInventoryItem } from '../inventory'

function inventory(mapGroupId: number | null = 7) {
  const state = new PlayerState()
  const scope = inventoryScopeId({ id: 12, mapGroupId })
  return {
    state,
    add: addInventoryItem.bind(null, state, scope),
    use: tryUseInventoryItem.bind(null, state, scope),
  }
}

it('enforces the cap of currency and only consumes affordable amounts', () => {
  const { state, add, use } = inventory()
  add('rupee', 9998)
  add('rupee', 10)
  expect(state.inventory.rupees).toBe(9999)
  expect(use('rupee', 10000, true)).toBe(false)
  expect(use('rupee', 2, false)).toBe(true)
  expect(state.inventory.rupees).toBe(9999)
  expect(use('rupee', 2, true)).toBe(true)
  expect(state.inventory.rupees).toBe(9997)
})

it('heals in half hearts, caps healing and expands capacity with containers', () => {
  const { state, add } = inventory()
  state.takeDamage(4)
  add('heart', -1)
  expect(state.health.currentHalfHearts).toBe(3)
  add('heart', 8)
  expect(state.health.currentHalfHearts).toBe(6)
  state.takeDamage(2)
  add('heart_container', 2)
  expect(state.health).toEqual({ currentHalfHearts: 8, maxHalfHearts: 10 })
})

it.each([
  ['just below the limit', 38, 1, 40], ['with more than fits', 38, 3, 40], ['at the limit', 40, 1, 40],
])('TESS-400: a heart container never raises the health above 20 hearts, but always heals: %s', (_case, max, amount, expected) => {
  const { state, add } = inventory()
  state.health = { currentHalfHearts: 5, maxHalfHearts: max }
  add('heart_container', amount)
  expect(state.health).toEqual({ currentHalfHearts: 5 + amount * 2, maxHalfHearts: expected })
})

it.each<[number | null, number]>([[7, 7], [0, 0], [null, -12]])('scopes keys for group %s', (group, scope) => {
  const { state, add, use } = inventory(group)
  add('small_key', 2)
  add('small_key', 0)
  expect(use('small_key', 4, true)).toBe(false)
  expect(use('small_key', 3, false)).toBe(true)
  expect(state.inventory.smallKeys).toEqual({ [scope]: 3 })
  expect(use('small_key', 2, true)).toBe(true)
  expect(state.inventory.smallKeys).toEqual({ [scope]: 1 })
  expect(use('boss_key', 1, false)).toBe(false)
  add('boss_key', 1)
  expect(use('boss_key', 9, false)).toBe(true)
  expect(state.inventory.bossKeys).toEqual({ [scope]: true })
  expect(use('boss_key', 9, true)).toBe(true)
  expect(state.inventory.bossKeys).toEqual({ [scope]: false })
  expect(use('boss_key', 1, true)).toBe(false)
})

it('checks owned equipment, whether it is in a slot or not', () => {
  const { state, add, use } = inventory()
  for (const id of ['lamp', 'axe', 'bow']) add('equipment', 1, id)
  expect(state.inventory.equipment).toEqual(['lamp', 'axe'])
  expect(['lamp', 'axe', 'bow', 'hammer'].map((id) => use('equipment', 1, false, id))).toEqual([true, true, true, false])
})

it('consumes only the matching piece of equipment', () => {
  const { state, add, use } = inventory()
  add('equipment', 1, 'axe')
  add('equipment', 1, 'bow')
  expect(use('equipment', 1, true, 'axe')).toBe(true)
  expect(use('equipment', 1, true, 'axe')).toBe(false)
  expect(state.inventory.equipment).toEqual([null, 'bow'])
  expect(use('equipment', 1, false, 'bow')).toBe(true)
})

it('ignores unknown pickups', () => {
  const { state, add } = inventory()
  add(undefined, 1)
  add('mystery', 2)
  expect(state).toEqual(new PlayerState())
})

it.each(['map', 'compass'] as const)('tracks the item "%s" for each map group', (itemType) => {
  const state = new PlayerState()
  expect(tryUseInventoryItem(state, 7, itemType, 1, false)).toBe(false)
  addInventoryItem(state, 7, itemType, 1)
  addInventoryItem(state, 7, itemType, 1)
  const other = itemType === 'map' ? 'compass' : 'map'
  expect([tryUseInventoryItem(state, 8, itemType, 1, true), tryUseInventoryItem(state, 7, other, 1, true)]).toEqual([false, false])
  expect(tryUseInventoryItem(state, 7, itemType, 1, false)).toBe(true)
  expect(tryUseInventoryItem(state, 7, itemType, 1, true)).toBe(true)
  expect(tryUseInventoryItem(state, 7, itemType, 1, false)).toBe(false)
})

it('tells custom items apart by their ID and uses up one at a time, in every map group', () => {
  const { state, add, use } = inventory()
  // The amount is a leftover of another item type in the editor.
  add('custom', 5, 'gem')
  add('custom', 1, 'gem')
  add('custom', 1, 'constructor')
  expect(use('custom', 1, true, 'rope')).toBe(false)
  expect(tryUseInventoryItem(state, 8, 'custom', 3, true, 'gem')).toBe(true)
  expect(use('custom', 1, false, 'gem')).toBe(true)
  expect(use('custom', 1, true, 'gem')).toBe(true)
  expect(use('custom', 1, true, 'gem')).toBe(false)
  expect(use('custom', 1, true, 'constructor')).toBe(true)
})

it.each(['heart', 'mystery', ''])('rejects the requirement "%s", also after a pickup', (itemType) => {
  const { add, use } = inventory()
  expect(use(itemType, 1, true)).toBe(false)
  add(itemType, 1)
  expect(use(itemType, 1, false)).toBe(false)
})

describe.each(['equipment', 'custom'])('TESS-554: "%s" without an ID', (itemType) => {
  it.each([undefined, '', ' '])('gives nothing and is never met: %j', (id) => {
    const { state, add, use } = inventory()
    expect(add(itemType, 1, id)).toBeNull()
    expect(structuredClone(state)).toEqual(structuredClone(new PlayerState()))
    add(itemType, 1, itemType)
    expect([use(itemType, 1, false, id), use(itemType, 1, true, id), use(itemType, 1, false, itemType)]).toEqual([false, false, true])
  })
})

describe('TESS-546: the type alone decides what an item is', () => {
  it.each(['rubie', 'rupees', 'Rupee', 'key', 'smallkey', 'dungeon_key', 'bosskey', 'heart_piece', 'heart container'])('"%s" is no type', (itemType) => {
    const { state, add, use } = inventory()
    state.takeDamage(1)
    const before = structuredClone(state)
    expect(add(itemType, 1)).toBeNull()
    expect(use(itemType, 1, false)).toBe(false)
    expect(structuredClone(state)).toEqual(before)
  })

  it('a quest item can have the ID of anything else', () => {
    const { state, add, use } = inventory()
    for (const id of ['rubie', 'smallkey', 'sword']) add('custom', 1, id)
    add('equipment', 1, 'axe')
    expect([[...state.inventory.customItems.keys()], [...state.inventory.ownedItems]]).toEqual([['rubie', 'smallkey', 'sword'], ['axe']])
    expect([state.inventory.rupees, state.inventory.smallKeys]).toEqual([0, {}])
    expect([use('equipment', 1, false, 'sword'), use('custom', 1, false, 'axe'), use('custom', 1, true, 'rubie')]).toEqual([false, false, true])
  })
})

describe('TESS-468: full grants', () => {
  const items = [{ id: 'sword' }]
  it.each(['rupee', 'heart', 'heart_container', 'small_key', 'boss_key', 'map', 'compass', 'equipment', 'custom'])('matches repeated pickups of %s', itemType => {
    const itemId = itemType === 'equipment' ? 'sword' : itemType === 'custom' ? 'herb' : undefined
    const amount = ['equipment', 'boss_key', 'map', 'compass'].includes(itemType) ? 1 : 2
    const state = new PlayerState()
    const expected = new PlayerState()
    state.takeDamage(4)
    expected.takeDamage(4)
    const args = [state, 7, { itemType, itemId }, amount, items] as const
    expect(canGrantItem(...args)).toBe(true)
    expect(state).toEqual(expected)
    for (let i = 0; i < amount; i++) addInventoryItem(expected, 7, itemType, 1, itemId)
    expect(grantItem(...args)).toBe(true)
    expect(state).toEqual(expected)
    if (amount === 1) expect(grantItem(...args)).toBe(false)
    if (itemType === 'map') expect(grantItem(state, 8, { itemType }, 1, items)).toBe(true)
  })

  it('rejects invalid and partial grants without mutation', () => {
    const state = new PlayerState()
    state.addRupees(9998)
    const before = structuredClone(state)
    for (const [itemType, amount, itemId] of [
      ['unknown', 1], ['equipment', 1, 'missing'], ['custom', 1], ['heart', 1],
      ['rupee', 2], ['heart_container', 18], ['map', 2], ['small_key', 0], ['rupee', 0.5],
    ] as const) expect(grantItem(state, 7, { itemType, itemId }, amount, items)).toBe(false)
    expect(structuredClone(state)).toEqual(before)
  })
})

it('TESS-467: gives of a gift what the player can take', () => {
  const state = new PlayerState()
  state.takeDamage(1)
  state.addRupees(9998)
  state.inventory.ownedItems.add('sword')
  giveItems(state, 7, [
    { itemType: 'equipment', itemId: 'sword', amount: 1 }, { itemType: 'equipment', itemId: 'gone', amount: 1 },
    { itemType: 'heart', amount: 4 }, { itemType: 'rupee', amount: 5 }, { itemType: 'custom', itemId: 'herb', amount: 3 }, { itemType: 'small_key', amount: 2 },
  ], [{ id: 'sword' }])
  const { inventory, health } = state
  expect([[...inventory.ownedItems], inventory.equipment, health.currentHalfHearts, inventory.rupees, inventory.customItems.get('herb'), inventory.smallKeys])
    .toEqual([['sword'], [null, null], 6, 9999, 3, { 7: 2 }])
})
