import { deletedContactSteps } from './equipment'
import { type ActionActor, type ActionBehavior, type ActionResult, resolveAction, type ResolvedActionStep } from './itemActions'
import { type ActionLoss, actionLoss, hasLostArt } from './itemLinks'
import type { Facing, SpriteAction } from './spriteActions'
import type { AttackAction, EnemyAttack, EnemyType } from './types'

/** Attacks have no tag of their own, because only the player is hit and does not look at it. */
const CONTACT_TAG = 'enemy'

const behaviorOf = ({ damage, contactAreas }: Pick<AttackAction, 'damage' | 'contactAreas'>): ActionBehavior => ({ type: 'directional_contact', contactTag: CONTACT_TAG, damage, contactAreas })

/** The action of a sequence for one facing, with the same rules as an item of the player. */
export function resolveAttackAction(entry: AttackAction, enemy: Pick<ActionActor, 'baseFrame' | 'actions'>, facing: Facing): ActionResult {
  return resolveAction(behaviorOf(entry), entry.spriteActionId, enemy, facing)
}

export type AttackProblem = 'missing_sprite_action' | 'missing_held_art' | 'lost_contact_areas'

/**
 * What is broken in an entry, or null. Directions without steps are not included, because they can be wanted.
 * Held art is only checked with the sprites of the project.
 */
export function entryProblem(entry: EnemyAttack['sequence'][number], actions: SpriteAction[], spriteIds?: ReadonlySet<number>): AttackProblem | null {
  if (entry.type !== 'action') return null
  const action = actions.find(({ id }) => id === entry.spriteActionId)
  if (!action) return 'missing_sprite_action'
  if (spriteIds && hasLostArt(action, spriteIds)) return 'missing_held_art'
  return deletedContactSteps({ behavior: entry }, action).length > 0 ? 'lost_contact_areas' : null
}

/** The first broken link of an attack to the sprite of its enemy, or null. */
export function attackProblem({ sequence }: EnemyAttack, actions: SpriteAction[], spriteIds?: ReadonlySet<number>): AttackProblem | null {
  for (const entry of sequence) {
    const problem = entryProblem(entry, actions, spriteIds)
    if (problem) return problem
  }
  return null
}

/** Whether a step of the attack has a contact area. Areas of deleted steps do not count. */
export function canHit({ sequence }: EnemyAttack, actions: SpriteAction[]): boolean {
  return sequence.some((entry) => {
    const action = entry.type === 'action' && actions.find(({ id }) => id === entry.spriteActionId)
    return action && Object.keys(entry.contactAreas).length > deletedContactSteps({ behavior: entry }, action).length
  })
}

/** What is shown for some time while a sequence runs. The step is null during a pause. */
export type SequenceFrame = { entryIndex: number; step: ResolvedActionStep | null; duration: number }

/** The whole sequence for one facing, or null if an action has no steps for it, so that the attack does not start. */
export function sequenceFrames({ sequence }: EnemyAttack, enemy: Pick<ActionActor, 'baseFrame' | 'actions'>, facing: Facing): SequenceFrame[] | null {
  const frames: SequenceFrame[] = []
  for (const [entryIndex, entry] of sequence.entries()) {
    if (entry.type === 'pause') {
      frames.push({ entryIndex, step: null, duration: entry.duration })
      continue
    }
    const resolved = resolveAttackAction(entry, enemy, facing)
    if (!resolved.ok) return null
    frames.push(...resolved.action.steps.map((step) => ({ entryIndex, step, duration: step.duration })))
  }
  return frames
}

export type AttackLoss = ActionLoss & { enemy: EnemyType; attack: EnemyAttack; spriteActionId: string }

/** What the attacks of these enemies can do before a change of their sprite, and cannot do after it. Each animation of an attack is listed once. */
export function attackLosses(enemyTypes: EnemyType[], before: SpriteAction[], after: SpriteAction[]): AttackLoss[] {
  return enemyTypes.flatMap((enemy) => (enemy.config.attacks ?? []).flatMap((attack) => before.flatMap((action): AttackLoss[] => {
    const entries = attack.sequence.filter((entry): entry is AttackAction => entry.type === 'action' && entry.spriteActionId === action.id)
    if (entries.length === 0) return []
    // Several strikes can use the same animation with areas in different steps.
    const contactAreas = Object.assign({}, ...entries.map((entry) => entry.contactAreas)) as AttackAction['contactAreas']
    const loss = actionLoss(behaviorOf({ damage: 0, contactAreas }), action, before, after)
    return loss ? [{ enemy, attack, spriteActionId: action.id, ...loss }] : []
  })))
}
