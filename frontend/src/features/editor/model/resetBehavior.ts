import type { ContactReactions } from './contactReactions'
import type { ObjectInstanceProperties, ResetBehavior } from './types'

/** When the objects of a destructible tile reset. It is only stored once the creator chooses it. */
export function tileResetBehavior({ resetBehavior }: ContactReactions): ResetBehavior {
  return resetBehavior ?? 'on_room_exit'
}

/**
 * When a placed object resets. A destructible one follows its tile unless it has an override. A `resetBehavior` that it
 * has from the time when its tile was not destructible does not count.
 */
export function effectiveResetBehavior(properties: Pick<ObjectInstanceProperties, 'resetBehavior' | 'resetOverride'>, reactions: ContactReactions | undefined): ResetBehavior {
  if (reactions?.destructible) return properties.resetOverride ?? tileResetBehavior(reactions)
  return properties.resetBehavior ?? 'never'
}
