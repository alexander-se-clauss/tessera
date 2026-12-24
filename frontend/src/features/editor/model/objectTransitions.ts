import type { MapObject, ObjectStateTransition, ObjectType, TransitionRule } from './types'

/**
 * The transitions of an object that can start. The tile defines from which state to which they lead,
 * and the placed object what starts them. A transition without a rule never starts.
 */
export function ruledTransitions(object: MapObject, objectType: ObjectType | undefined): Array<ObjectStateTransition & TransitionRule> {
  const { isStateful, stateTransitions = [] } = objectType?.config ?? {}
  if (!isStateful) return []
  return stateTransitions.flatMap((transition) => {
    const rule = object.properties.transitionRules?.[transition.id]
    return rule ? [{ ...transition, ...rule }] : []
  })
}
