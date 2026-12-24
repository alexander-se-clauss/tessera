import type { MapObject, ObjectStateTransition, ObjectType, TransitionRule } from './types'

/**
 * The transitions of an object that can start. The tile defines from which state to which they lead,
 * and the placed object what starts them. A transition without a rule never starts.
 */
export function ruledTransitions(object: MapObject, objectType: ObjectType | undefined): Array<ObjectStateTransition & TransitionRule> {
  const { isStateful, stateTransitions = [] } = objectType?.config ?? {}
  if (!isStateful) return []
  return stateTransitions.flatMap(({ id, fromStateId, toStateId }) => {
    const rule = object.properties.transitionRules?.[id]
    // Before migration V26, the tile had a condition and an item too. They must not get mixed in.
    return rule ? [{ id, fromStateId, toStateId, condition: rule.condition, requirement: rule.requirement }] : []
  })
}
