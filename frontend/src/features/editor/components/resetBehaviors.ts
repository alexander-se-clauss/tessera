import type { ResetBehavior } from '../model/types'

/** When something that was placed on a map goes back to how it was. */
export const RESET_BEHAVIORS: ReadonlyArray<{ value: ResetBehavior; label: string }> = [
  { value: 'never', label: 'Never' },
  { value: 'on_room_exit', label: 'On leaving the map' },
  { value: 'on_group_exit', label: 'On leaving the map group' },
  { value: 'on_respawn', label: 'On respawn' },
]

/** Tells what "Never" means for an object that can be destroyed. */
export function destructibleResetLabel(behavior: ResetBehavior): string {
  return behavior === 'never' ? 'Never (destroyed only once)' : RESET_BEHAVIORS.find(({ value }) => value === behavior)?.label ?? behavior
}
