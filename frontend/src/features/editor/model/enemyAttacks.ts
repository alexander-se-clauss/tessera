import { deletedContactSteps } from './equipment'
import { type ActionActor, type ActionResult, resolveAction } from './itemActions'
import type { Facing, SpriteAction } from './spriteActions'
import type { AttackAction, EnemyAttack } from './types'

/** Attacks have no tag of their own, because only the player is hit and does not look at it. */
const CONTACT_TAG = 'enemy'

/** The action of a sequence for one facing, with the same rules as an item of the player. */
export function resolveAttackAction({ spriteActionId, damage, contactAreas }: AttackAction, enemy: Pick<ActionActor, 'baseFrame' | 'actions'>, facing: Facing): ActionResult {
  return resolveAction({ type: 'directional_contact', contactTag: CONTACT_TAG, damage, contactAreas }, spriteActionId, enemy, facing)
}

export type AttackProblem = 'missing_sprite_action' | 'lost_contact_areas'

/** The first broken link of an attack to the sprite of its enemy, or null. Directions without steps are not one, because they can be wanted. */
export function attackProblem({ sequence }: EnemyAttack, actions: SpriteAction[]): AttackProblem | null {
  for (const entry of sequence) {
    if (entry.type !== 'action') continue
    const action = actions.find(({ id }) => id === entry.spriteActionId)
    if (!action) return 'missing_sprite_action'
    if (deletedContactSteps({ behavior: entry }, action).length > 0) return 'lost_contact_areas'
  }
  return null
}
