import { expect, it } from 'vitest'
import { makeComposedTileset, makeObjectType, PROPS_ID } from '../../__tests__/harness/fixtures'
import { type Drop, type DropChances, dropProblem, effectiveDrops, NO_DROPS, nothingChance, rollDrop } from '../drops'
import { resolveObjectTypes } from '../objectSolidity'

const CHANCES: DropChances = { heart: 25, rupee1: 6, rupee5: 3, rupee10: 1 }
const HEART: Drop = { type: 'heart' }
const rupees = (amount: 1 | 5 | 10): Drop => ({ type: 'rupee', amount })
const LAST = 1 - Number.EPSILON

it.each<[number, Drop | null]>([
  [0, HEART], [0.2499, HEART], [0.25, rupees(1)], [0.3099, rupees(1)], [0.3101, rupees(5)], [0.3399, rupees(5)], [0.3401, rupees(10)], [0.3499, rupees(10)], [0.3501, null], [LAST, null],
])('a roll of %f gives the drop of its share', (roll, drop) => {
  expect(rollDrop(CHANCES, () => roll)).toEqual(drop)
})

it('gives every drop as often as its chance, and rolls only once', () => {
  const counts = new Map<string, number>()
  let rolls = 0
  for (let step = 0; step < 100; step += 1) {
    const drop = rollDrop(CHANCES, () => { rolls += 1; return (step + 0.5) / 100 })
    const name = JSON.stringify(drop)
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  expect(rolls).toBe(100)
  expect(Object.fromEntries(counts)).toEqual({
    [JSON.stringify(HEART)]: 25, [JSON.stringify(rupees(1))]: 6, [JSON.stringify(rupees(5))]: 3, [JSON.stringify(rupees(10))]: 1, null: 65,
  })
  expect(nothingChance(CHANCES)).toBe(65)
})

it.each<[keyof DropChances, Drop]>([['heart', HEART], ['rupee1', rupees(1)], ['rupee5', rupees(5)], ['rupee10', rupees(10)]])('%s can be guaranteed, and nothing drops without chances', (kind, drop) => {
  for (const roll of [0, 0.5, LAST]) {
    expect(rollDrop({ ...NO_DROPS, [kind]: 100 }, () => roll)).toEqual(drop)
    expect(rollDrop(NO_DROPS, () => roll)).toBeNull()
  }
})

it('accepts whole percentages up to 100 in total, for the four drops only', () => {
  for (const valid of [NO_DROPS, CHANCES, { ...NO_DROPS, rupee10: 100 }, { heart: 25, rupee1: 25, rupee5: 25, rupee10: 25 }]) expect(dropProblem(valid)).toBeNull()
  for (const heart of [-1, 0.5, 101, NaN]) expect(dropProblem({ ...NO_DROPS, heart })).toBe('Enter whole percentages from 0 to 100.')
  expect(dropProblem({ ...CHANCES, rupee10: 67 })).toBe('The chances add up to more than 100%.')
  const missing: Partial<DropChances> = { ...CHANCES }
  delete missing.rupee5
  for (const invalid of [missing, { ...CHANCES, rupee20: 1 }]) expect(dropProblem(invalid as DropChances)).toBe('Enter a chance for a heart, 1, 5 and 10 rupees.')
})

it('a placement follows the current defaults until it has its own chances, which replace all of them', () => {
  const own = { ...NO_DROPS, rupee5: 40 }
  for (const defaults of [CHANCES, { ...NO_DROPS, heart: 100 }]) {
    expect(effectiveDrops(defaults, undefined)).toEqual(defaults)
    expect(effectiveDrops(defaults, null)).toEqual(defaults)
    expect(effectiveDrops(defaults, NO_DROPS)).toEqual(NO_DROPS)
    expect(effectiveDrops(defaults, own)).toEqual(own)
  }
  expect(effectiveDrops(undefined, undefined)).toEqual(NO_DROPS)
})

it('object types get the drops of their tile', () => {
  const typeWith = (settings: object) => {
    const tileset = makeComposedTileset(PROPS_ID, 'Props', ['0,0'], [{ id: 'g', name: 'G', type: 'object', tiles: ['0,0'], tileRefs: [{ tileId: 7, x: 0, y: 0 }], metadata: { tileOverrides: { 7: settings } } }])
    return resolveObjectTypes([makeObjectType('bush', 'Bush', 0)], [tileset])[0].config
  }
  expect(typeWith({ drops: CHANCES }).drops).toEqual(CHANCES)
  expect(typeWith({}).drops).toBeUndefined()
})
