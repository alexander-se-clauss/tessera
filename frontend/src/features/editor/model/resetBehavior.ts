import { type ContactReactions, isDestructible } from './contactReactions'
import type { ObjectInstanceProperties, ResetBehavior } from './types'

/** When the objects of a destructible tile reset. Tiles from before the setting do not have it. */
export function tileResetBehavior({ resetBehavior }: ContactReactions): ResetBehavior {
  return resetBehavior ?? 'on_room_exit'
}

/**
 * When a placed object resets. A destructible one follows its tile unless it has an override. Its own `resetBehavior` is
 * from before the tile had a default, when it was also stored without a choice, so it does not count anymore.
 */
export function effectiveResetBehavior(properties: Pick<ObjectInstanceProperties, 'resetBehavior' | 'resetOverride'>, reactions: ContactReactions | undefined): ResetBehavior {
  if (reactions && isDestructible(reactions)) return properties.resetOverride ?? tileResetBehavior(reactions)
  return properties.resetBehavior ?? 'never'
}
