import { completeEnemyConfig, NEW_ENEMY_CONFIG } from '../../model/enemies'
import type { DropChances } from '../../model/drops'
import { nextName } from '../../model/nextName'
import type { ProjectSounds } from '../../model/soundCues'
import type { SpriteAction } from '../../model/spriteActions'
import { MAX_HALF_HEARTS } from '../../preview/engine/PlayerState'
import { MAX_HIT_POINTS } from '../../model/contactReactions'
import type { EnemyAttack, EnemyConfig, EnemyMovement, EnemySenses, EnemyType, EnemyTypeRequest } from '../../model/types'
import { clampSpeed, collisionErrors, type CollisionField, type CollisionForm, formToCollisionBox, storedBoxToForm } from '../actor-settings/actorForm'
import { type NewBrokenLink, newBrokenLink } from './attackDraft'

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
  noticesPlayer: boolean
  attacks: EnemyAttack[]
  sounds: ProjectSounds
  drops: DropChances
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
export type EnemyGroupId = 'movement' | 'senses' | 'fight' | 'drops' | 'sounds' | 'collision' | 'attack' | 'entry' | 'contact'

export type EnemySection = 'character' | 'attacks'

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

export const fieldId = (name: CollisionField | 'spriteId' | 'attackAnimation' | 'contactAreas') => `enemy-field-${name}`

/** A field that keeps the enemy from being saved, and what has to be shown to see it. */
export type EnemyProblem = {
  fieldId: string
  section: EnemySection
  group?: EnemyGroupId
  /** The entry of an attack that has to be selected. */
  link?: NewBrokenLink
}

/** The first field that has to be corrected before saving. The sprites are given with their actions. */
export function firstProblem({ form, stored }: Pick<EnemyDraft, 'form' | 'stored'>, sprites: ReadonlyMap<number, SpriteAction[]>): EnemyProblem | null {
  const actions = form.spriteId === '' ? undefined : sprites.get(form.spriteId)
  if (!actions) return { section: 'character', fieldId: fieldId('spriteId') }
  const [field] = Object.keys(collisionErrors(form)) as CollisionField[]
  if (field) return { section: 'character', fieldId: fieldId(field), group: 'collision' }
  const link = newBrokenLink(form.attacks, stored?.attacks ?? [], actions)
  if (!link) return null
  return link.missing === 'action'
    ? { section: 'attacks', fieldId: fieldId('attackAnimation'), group: 'entry', link }
    : { section: 'attacks', fieldId: fieldId('contactAreas'), group: 'contact', link }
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
  const { touchDamage, hitPoints, immuneTags, attacks, sounds, drops } = form
  return {
    name: form.name,
    spriteId: Number(form.spriteId),
    config: { moveSpeed: clampSpeed(form.moveSpeed), collisionBox: formToCollisionBox(form), movement: formToMovement(form), touchDamage, hitPoints, immuneTags, senses: formToSenses(form), attacks, sounds, drops },
  }
}
