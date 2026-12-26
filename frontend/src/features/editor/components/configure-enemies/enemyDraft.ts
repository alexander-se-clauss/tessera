import { completeEnemyConfig } from '../../model/enemies'
import { nextName } from '../../model/nextName'
import type { EnemyConfig, EnemyType, EnemyTypeRequest } from '../../model/types'
import { clampSpeed, collisionErrors, type CollisionField, type CollisionForm, formToCollisionBox, storedBoxToForm } from '../actor-settings/actorForm'

/** The same limit as in `EnemyTypeRequest` of the backend. */
export const MAX_NAME_LENGTH = 120

/** The settings of an enemy type as the fields show them. */
export type EnemyForm = CollisionForm & {
  name: string
  spriteId: number | ''
  moveSpeed: string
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
export type EnemyGroupId = 'movement' | 'collision'

/** The settings as the fields show them. */
function configToForm(config?: EnemyConfig) {
  const { moveSpeed, collisionBox } = completeEnemyConfig(config)
  return { moveSpeed: String(moveSpeed), ...storedBoxToForm(collisionBox) }
}

export function enemyToDraft({ id, name, spriteId, config }: EnemyType): EnemyDraft {
  const form = { name, spriteId, ...configToForm(config) }
  return { key: id, id, stored: form, form }
}

const unstoredDraft = (form: EnemyForm): EnemyDraft => ({ key: crypto.randomUUID(), id: null, stored: null, form })

export function newEnemy(taken: Array<{ name: string }>, spriteId: number | ''): EnemyDraft {
  return unstoredDraft({ name: nextName('Enemy', taken), spriteId, ...configToForm() })
}

/** A copy with the settings that are shown, and a name that is still free. */
export function duplicateEnemy({ form }: EnemyDraft, taken: Array<{ name: string }>): EnemyDraft {
  return unstoredDraft({ ...form, name: nextName(`${form.name.slice(0, MAX_NAME_LENGTH - 10)} copy`, taken) })
}

/** Whether something would be lost if the draft was dropped. */
export function hasUnsavedChanges({ stored, form }: EnemyDraft): boolean {
  return stored === null || (Object.keys(form) as Array<keyof EnemyForm>).some((field) => form[field] !== stored[field])
}

export const fieldId = (name: CollisionField | 'spriteId') => `enemy-field-${name}`

/** The first field that has to be corrected before saving. */
export function firstProblem(form: EnemyForm, spriteIds: ReadonlySet<number>): { fieldId: string; group?: EnemyGroupId } | null {
  if (form.spriteId === '' || !spriteIds.has(form.spriteId)) return { fieldId: fieldId('spriteId') }
  const [field] = Object.keys(collisionErrors(form)) as CollisionField[]
  return field ? { fieldId: fieldId(field), group: 'collision' } : null
}

/** Only for a form without problems. */
export function formToRequest(form: EnemyForm): EnemyTypeRequest {
  return {
    name: form.name,
    spriteId: Number(form.spriteId),
    config: { moveSpeed: clampSpeed(form.moveSpeed), collisionBox: formToCollisionBox(form) },
  }
}
