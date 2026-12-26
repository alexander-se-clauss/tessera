import { completeEnemyConfig, NEW_ENEMY_CONFIG } from '../../model/enemies'
import { nextName } from '../../model/nextName'
import { MAX_HALF_HEARTS } from '../../preview/engine/PlayerState'
import { MAX_HIT_POINTS } from '../../model/contactReactions'
import type { EnemyAttack, EnemyConfig, EnemyMovement, EnemyReturn, EnemySenses, EnemyType, EnemyTypeRequest } from '../../model/types'
import { clampSpeed, collisionErrors, type CollisionField, type CollisionForm, formToCollisionBox, storedBoxToForm } from '../actor-settings/actorForm'

/** The same limit as in `EnemyTypeRequest` of the backend. */
export const MAX_NAME_LENGTH = 120

export type PatrolAxis = Extract<EnemyMovement, { type: 'patrol' }>['axis']

/** In tiles. The same limits as `EnemyMovementRequest` in the backend. */
export const wayLimits = { min: 1, max: 20 }

/** Both ranges in tiles. The same limits as `EnemySensesRequest` in the backend. */
export const senseLimits = { min: 1, max: 20 }
const NEW_SENSES: EnemySenses = { range: 4, giveUpRange: 6, needsClearView: true, reaction: 'follow', followSpeed: 2.5 }

/** The same limits as `EnemyConfigRequest` in the backend. */
export const touchDamageLimits = { min: 0, max: MAX_HALF_HEARTS }
export const hitPointLimits = { min: 1, max: MAX_HIT_POINTS }
export const MAX_IMMUNE_TAGS = 50

/** The settings of an enemy type as the fields show them. */
export type EnemyForm = CollisionForm & EnemySenses & {
  name: string
  spriteId: number | ''
  moveSpeed: string
  movement: EnemyMovement['type']
  /** The values of all types, so that they are still there after changing the type back. */
  wanderRadius: number
  patrolAxis: PatrolAxis
  patrolDistance: number
  touchDamage: number
  hitPoints: number
  immuneTags: string[]
  returns: EnemyReturn
  noticesPlayer: boolean
  /** Kept as they are. */
  attacks: EnemyAttack[]
}

/** The enemy type that is being edited. */
export type EnemyDraft = {
  /** Stays the same when a new enemy type is stored. */
  key: string
  /** Null until it is stored for the first time. */
  id: string | null
  /** What is stored. Null until then. */
  stored: EnemyForm | null
  form: EnemyForm
}

/** The groups of the inspector that can be closed. */
export type EnemyGroupId = 'movement' | 'senses' | 'fight' | 'collision'

/** The settings as the fields show them. */
function configToForm(config: EnemyConfig) {
  const { moveSpeed, collisionBox, movement, senses, ...fight } = completeEnemyConfig(config)
  return {
    moveSpeed: String(moveSpeed),
    ...storedBoxToForm(collisionBox),
    movement: movement.type,
    wanderRadius: movement.type === 'wander' ? movement.radius : 3,
    patrolAxis: movement.type === 'patrol' ? movement.axis : 'horizontal' as const,
    patrolDistance: movement.type === 'patrol' ? movement.distance : 3,
    ...fight,
    noticesPlayer: senses !== null,
    ...(senses ?? NEW_SENSES),
  }
}

export function enemyToDraft({ id, name, spriteId, config }: EnemyType): EnemyDraft {
  const form = { name, spriteId, ...configToForm(config) }
  return { key: id, id, stored: form, form }
}

const unstoredDraft = (form: EnemyForm): EnemyDraft => ({ key: crypto.randomUUID(), id: null, stored: null, form })

export function newEnemy(taken: Array<{ name: string }>, spriteId: number | ''): EnemyDraft {
  return unstoredDraft({ name: nextName('Enemy', taken), spriteId, ...configToForm(NEW_ENEMY_CONFIG) })
}

/** A copy with the settings that are shown, and a name that is still free. */
export function duplicateEnemy({ form }: EnemyDraft, taken: Array<{ name: string }>): EnemyDraft {
  return unstoredDraft({ ...form, name: nextName(`${form.name.slice(0, MAX_NAME_LENGTH - 10)} copy`, taken) })
}

/** Whether something would be lost if the draft was dropped. */
export function hasUnsavedChanges({ stored, form }: EnemyDraft): boolean {
  return stored === null || (Object.keys(form) as Array<keyof EnemyForm>).some((field) => JSON.stringify(form[field]) !== JSON.stringify(stored[field]))
}

export const fieldId = (name: CollisionField | 'spriteId') => `enemy-field-${name}`

/** The first field that has to be corrected before saving. */
export function firstProblem(form: EnemyForm, spriteIds: ReadonlySet<number>): { fieldId: string; group?: EnemyGroupId } | null {
  if (form.spriteId === '' || !spriteIds.has(form.spriteId)) return { fieldId: fieldId('spriteId') }
  const [field] = Object.keys(collisionErrors(form)) as CollisionField[]
  return field ? { fieldId: fieldId(field), group: 'collision' } : null
}

function formToMovement({ movement, wanderRadius, patrolAxis, patrolDistance }: EnemyForm): EnemyMovement {
  switch (movement) {
    case 'stand': return { type: movement }
    case 'wander': return { type: movement, radius: wanderRadius }
    case 'patrol': return { type: movement, axis: patrolAxis, distance: patrolDistance }
  }
}

function formToSenses({ noticesPlayer, range, giveUpRange, needsClearView, reaction, followSpeed }: EnemyForm): EnemySenses | null {
  return noticesPlayer ? { range, giveUpRange, needsClearView, reaction, followSpeed } : null
}

/** Only for a form without problems. */
export function formToRequest(form: EnemyForm): EnemyTypeRequest {
  const { touchDamage, hitPoints, immuneTags, returns, attacks } = form
  return {
    name: form.name,
    spriteId: Number(form.spriteId),
    config: { moveSpeed: clampSpeed(form.moveSpeed), collisionBox: formToCollisionBox(form), movement: formToMovement(form), touchDamage, hitPoints, immuneTags, returns, senses: formToSenses(form), attacks },
  }
}
