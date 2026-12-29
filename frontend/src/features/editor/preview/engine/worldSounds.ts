import type { SoundChoice, SoundCue } from '../../model/soundCues'
import type { ItemRequirement, MapObject, ObjectStateDef, ObjectStateTransitionCondition, ObjectType } from '../../model/types'

/** An object that has just gone to another state. */
export type StateChange = {
  object: MapObject
  fromStateId: string
  toStateId: string
  /** "action": an item action has reached the object. "defeat": it has also lost its last hit points. */
  cause: ObjectStateTransitionCondition | 'action' | 'defeat'
  /** What was needed for it. */
  usedItem?: ItemRequirement
  /** Other changes of the same interaction were before this one. */
  isContinued?: boolean
}

/** Tiles do not say what they are, so the sound follows from what the change does. */
export function stateChangeCue({ object, fromStateId, toStateId, cause }: StateChange, objectType: ObjectType | undefined): SoundCue {
  const blocks = (stateId: string) => isBlocking(objectType?.config.stateDefs?.find(({ id }) => id === stateId))
  const isOpened = blocks(fromStateId) && !blocks(toStateId)
  if (cause === 'defeat' || (cause === 'action' && isOpened)) return 'break'
  if (cause === 'on_interact' && object.properties.interaction?.type === 'collect') return 'chest'
  return blocks(fromStateId) === blocks(toStateId) ? 'switch' : 'door'
}

/** The own sound of the transition between the states, whatever starts it. */
export function ownTransitionSound({ fromStateId, toStateId }: StateChange, objectType: ObjectType | undefined): SoundChoice | null {
  return objectType?.config.stateTransitions?.find((transition) => transition.fromStateId === fromStateId && transition.toStateId === toStateId)?.sound ?? null
}

function isBlocking(state: ObjectStateDef | undefined): boolean {
  return state !== undefined && !state.absent && state.collision === 'solid'
}
