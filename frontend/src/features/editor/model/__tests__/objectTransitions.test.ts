import { describe, expect, it } from 'vitest'
import { makeObject, makeObjectType } from '../../__tests__/harness/fixtures'
import type { ObjectInstanceProperties, ObjectStateTransition, ObjectType, TransitionRule } from '../types'
import { ruledTransitions, ruleFor, withTransitionRule } from '../objectTransitions'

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

  it('keeps an item that is stored for a trigger', () => {
    const rule: TransitionRule = { condition: 'on_trigger', requirement: KEY }
    expect(ruled({ transitionRule: rule })).toEqual({ opens: rule, 'goes-on': rule })
  })
})

it('TESS-442: a rule replaces the one before, also with "Never"', () => {
  const before = propertiesWith({ transitionRule: TOUCHED, resetBehavior: 'on_respawn' })
  expect(withTransitionRule(before, NEEDS_KEY)).toStrictEqual({ objectTypeId: 'door', resetBehavior: 'on_respawn', transitionRule: NEEDS_KEY })
  expect(withTransitionRule(before, undefined)).toStrictEqual({ objectTypeId: 'door', resetBehavior: 'on_respawn' })
  expect(before.transitionRule).toEqual(TOUCHED)
})

it('TESS-442: a rule has no item for a trigger', () => {
  expect(ruleFor('on_trigger', KEY)).toStrictEqual({ condition: 'on_trigger' })
  for (const condition of ['on_interact', 'on_touched', 'on_pushed'] as const) {
    expect(ruleFor(condition, KEY)).toStrictEqual({ condition, requirement: KEY })
    expect(ruleFor(condition, undefined)).toStrictEqual({ condition })
  }
})
