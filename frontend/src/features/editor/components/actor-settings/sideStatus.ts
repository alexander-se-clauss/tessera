import type { Facing, SpriteAction } from '../../model/spriteActions'
import { linkedSide } from '../../sprites/model/actionDraft'

export type SideStatus = 'empty' | 'ready' | 'linked' | 'invalid'

/** What an action has for a side. One without steps can still be chosen, to see what is missing. */
export function sideStatus(action: SpriteAction | null, side: Facing): SideStatus {
  const sequence = action?.sequences[side]
  const link = action && linkedSide(action, side)
  if (!sequence) return 'empty'
  if (!link) return 'ready'
  const source = action.sequences[link]
  return source && 'steps' in source ? 'linked' : 'invalid'
}
