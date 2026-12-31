import type { ItemRequirement, MapObject, ObjectInstanceProperties, ObjectStateTransition, ObjectStateTransitionCondition, ObjectType, TransitionRule } from './types'

/**
 * The transitions of an object that can start. The tile defines from which state to which they lead,
 * and the placed object what starts them. A transition without a rule never starts.
 */
export function ruledTransitions(object: MapObject, objectType: ObjectType | undefined): Array<ObjectStateTransition & TransitionRule> {
  const { isStateful, stateTransitions = [] } = objectType?.config ?? {}
  const rule = object.properties.transitionRule
  if (!isStateful || !rule) return []
  return stateTransitions.map(({ id, fromStateId, toStateId }) => ({ id, fromStateId, toStateId, condition: rule.condition, requirement: rule.requirement }))
}

/** Gives the object one rule for all transitions. Without a rule, no transition starts. */
export function withTransitionRule(properties: ObjectInstanceProperties, rule: TransitionRule | undefined): ObjectInstanceProperties {
  const next = { ...properties, transitionRule: rule }
  if (!rule) delete next.transitionRule
  return next
}

/** A trigger can arrive while the player is somewhere else, so it needs no item. */
export function ruleFor(condition: ObjectStateTransitionCondition, requirement: ItemRequirement | undefined): TransitionRule {
  return condition === 'on_trigger' || !requirement ? { condition } : { condition, requirement }
}
