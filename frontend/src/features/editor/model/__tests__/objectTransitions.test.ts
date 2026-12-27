import { describe, expect, it } from 'vitest'
import { makeObject, makeObjectType } from '../../__tests__/harness/fixtures'
import type { ObjectInstanceProperties, ObjectStateTransition, ObjectType, TransitionRule } from '../types'
import { hasDifferentRules, ruledTransitions, ruleFor, withTransitionRule } from '../objectTransitions'

const OPENS = { id: 'opens', fromStateId: 'closed', toStateId: 'half' }
const GOES_ON = { id: 'goes-on', fromStateId: 'half', toStateId: 'open' }
const CLOSES = { id: 'closes', fromStateId: 'open', toStateId: 'closed' }
const KEY = { item: 'small_key', consume: true }
const TOUCHED: TransitionRule = { condition: 'on_touched' }
const NEEDS_KEY: TransitionRule = { condition: 'on_interact', requirement: KEY }

function typeWith(stateTransitions: ObjectStateTransition[], isStateful = true): ObjectType {
  const type = makeObjectType('door', 'door', 0)
  return { ...type, config: { ...type.config, isStateful, stateTransitions } }
}

function propertiesWith(rules: Partial<ObjectInstanceProperties>): ObjectInstanceProperties {
  return { objectTypeId: 'door', ...rules }
}

function ruled(rules: Partial<ObjectInstanceProperties>, type = typeWith([OPENS, GOES_ON])) {
  const transitions = ruledTransitions({ ...makeObject('d', 'door', 0, 0), properties: propertiesWith(rules) }, type)
  return Object.fromEntries(transitions.map(({ id, condition, requirement }) => [id, requirement ? { condition, requirement } : { condition }]))
}

describe('TESS-442: ruledTransitions', () => {
  it('uses the rule of the object for all transitions, also for one that the tile gets later', () => {
    expect(ruled({ transitionRule: NEEDS_KEY })).toEqual({ opens: NEEDS_KEY, 'goes-on': NEEDS_KEY })
    expect(ruled({ transitionRule: NEEDS_KEY }, typeWith([OPENS, GOES_ON, CLOSES]))).toEqual({ opens: NEEDS_KEY, 'goes-on': NEEDS_KEY, closes: NEEDS_KEY })
  })

  it('never starts a transition without a rule, or of a tile that has no states any more', () => {
    expect(ruled({})).toEqual({})
    expect(ruled({ transitionRule: TOUCHED }, typeWith([OPENS], false))).toEqual({})
  })

  it.each<[string, Record<string, TransitionRule>]>([
    ['equal rules', { opens: NEEDS_KEY, 'goes-on': NEEDS_KEY }],
    ['different rules', { opens: NEEDS_KEY, 'goes-on': TOUCHED }],
    ['"Never" for one transition', { opens: TOUCHED }],
    ['an item for a trigger', { opens: { condition: 'on_trigger', requirement: KEY } }],
  ])('keeps older objects with %s', (_name, transitionRules) => {
    expect(ruled({ transitionRules })).toEqual(transitionRules)
    expect(ruled({ transitionRules }, typeWith([OPENS, GOES_ON, CLOSES]))).toEqual(transitionRules)
  })
})

describe('TESS-442: hasDifferentRules', () => {
  const isDifferent = (first?: TransitionRule, second?: TransitionRule) => (
    hasDifferentRules(propertiesWith({ transitionRules: { ...(first && { opens: first }), ...(second && { 'goes-on': second }) } }), [OPENS, GOES_ON])
  )
  const needs = (requirement: TransitionRule['requirement']): TransitionRule => ({ condition: 'on_interact', requirement })

  it('compares the condition and the item', () => {
    expect(isDifferent()).toBe(false)
    expect(isDifferent(TOUCHED, { ...TOUCHED })).toBe(false)
    expect(isDifferent(NEEDS_KEY, needs({ consume: true, item: 'small_key', itemId: undefined }))).toBe(false)
    expect(isDifferent(TOUCHED)).toBe(true)
    expect(isDifferent(undefined, TOUCHED)).toBe(true)
    expect(isDifferent(TOUCHED, { condition: 'on_trigger' })).toBe(true)
    expect(isDifferent(NEEDS_KEY, needs(undefined))).toBe(true)
    expect(isDifferent(NEEDS_KEY, needs({ ...KEY, consume: false }))).toBe(true)
    expect(isDifferent(needs({ ...KEY, item: 'custom', itemId: 'gem' }), needs({ ...KEY, item: 'custom', itemId: 'rope' }))).toBe(true)
  })

  it('ignores rules of transitions that the tile no longer has', () => {
    expect(hasDifferentRules(propertiesWith({ transitionRules: { opens: TOUCHED, removed: NEEDS_KEY } }), [OPENS])).toBe(false)
  })

  it('is false for the single rule', () => {
    expect(hasDifferentRules(propertiesWith({ transitionRule: TOUCHED }), [OPENS, GOES_ON, CLOSES])).toBe(false)
  })
})

it('TESS-442: a single rule replaces the older ones, also with "Never"', () => {
  const older = propertiesWith({ transitionRules: { opens: TOUCHED }, resetBehavior: 'on_respawn' })
  const changed = withTransitionRule(older, NEEDS_KEY)
  expect(changed).toStrictEqual({ objectTypeId: 'door', resetBehavior: 'on_respawn', transitionRule: NEEDS_KEY })
  expect(withTransitionRule(older, undefined)).toStrictEqual({ objectTypeId: 'door', resetBehavior: 'on_respawn' })
  expect(withTransitionRule(changed, undefined)).toStrictEqual({ objectTypeId: 'door', resetBehavior: 'on_respawn' })
  expect(older.transitionRules).toEqual({ opens: TOUCHED })
})

it('TESS-442: a rule has no item for a trigger', () => {
  expect(ruleFor('on_trigger', KEY)).toStrictEqual({ condition: 'on_trigger' })
  for (const condition of ['on_interact', 'on_touched', 'on_pushed'] as const) {
    expect(ruleFor(condition, KEY)).toStrictEqual({ condition, requirement: KEY })
    expect(ruleFor(condition, undefined)).toStrictEqual({ condition })
  }
})
