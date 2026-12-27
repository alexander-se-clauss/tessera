import type { ItemRequirement, MapObject, ObjectInstanceProperties, ObjectStateTransition, ObjectStateTransitionCondition, ObjectType, TransitionRule } from './types'

/**
 * The transitions of an object that can start. The tile defines from which state to which they lead,
 * and the placed object what starts them. A transition without a rule never starts.
 */
export function ruledTransitions(object: MapObject, objectType: ObjectType | undefined): Array<ObjectStateTransition & TransitionRule> {
  const { isStateful, stateTransitions = [] } = objectType?.config ?? {}
  if (!isStateful) return []
  return stateTransitions.flatMap(({ id, fromStateId, toStateId }) => {
    const rule = transitionRuleOf(object.properties, id)
    // Before migration V26, the tile had a condition and an item too. They must not get mixed in.
    return rule ? [{ id, fromStateId, toStateId, condition: rule.condition, requirement: rule.requirement }] : []
  })
}

/** What starts a transition of a placed object: the rule of the object, or the one that an older object has for this transition. */
export function transitionRuleOf({ transitionRule, transitionRules }: ObjectInstanceProperties, transitionId: string): TransitionRule | undefined {
  return transitionRule ?? transitionRules?.[transitionId]
}

/** Whether an older object has different rules for the transitions of its tile. */
export function hasDifferentRules(properties: ObjectInstanceProperties, transitions: ObjectStateTransition[]): boolean {
  const [first, ...others] = transitions.map(({ id }) => transitionRuleOf(properties, id))
  return others.some((rule) => !isSameRule(first, rule))
}

/** Gives the object one rule for all transitions, which replaces older ones. Without a rule, no transition starts. */
export function withTransitionRule(properties: ObjectInstanceProperties, rule: TransitionRule | undefined): ObjectInstanceProperties {
  const next = { ...properties, transitionRule: rule }
  if (!rule) delete next.transitionRule
  delete next.transitionRules
  return next
}

/** A trigger can arrive while the player is somewhere else, so it needs no item. */
export function ruleFor(condition: ObjectStateTransitionCondition, requirement: ItemRequirement | undefined): TransitionRule {
  return condition === 'on_trigger' || !requirement ? { condition } : { condition, requirement }
}

function isSameRule(a: TransitionRule | undefined, b: TransitionRule | undefined): boolean {
  return a?.condition === b?.condition
    && a?.requirement?.item === b?.requirement?.item
    && (a?.requirement?.itemId ?? '') === (b?.requirement?.itemId ?? '')
    && Boolean(a?.requirement?.consume) === Boolean(b?.requirement?.consume)
}
