import { emptyEquipment, emptyLoadout, type Equipment, type Loadout } from '../../model/equipment'
import type { ActionBinding } from '../../model/itemActions'
import type { SpriteAction } from '../../model/spriteActions'
import type { PlayerConfig } from '../../model/types'
import { type CollisionField, collisionErrors } from '../actor-settings/actorForm'
import type { GroupState } from '../actor-settings/useGroups'
import { formToConfig, type PlayerConfigForm } from './playerConfigForm'

/** Everything that the dialog edits. All sections change the same draft. */
export type PlayerDraft = {
  form: PlayerConfigForm
  equipment: Equipment
  loadout: Loadout
}

/** What the project has, as the dialog was opened with it. */
export type StoredPlayer = { equipment: Equipment; loadout: Loadout }

export type PlayerSetup = {
  playerConfig: PlayerConfig
  /** Null if only values of the character changed. */
  equipment: Equipment | null
}

export type PlayerSection = 'character' | 'items' | 'equipment'

/** The groups of the inspectors that can be closed. */
export type InspectorGroupId = 'movement' | 'damage' | 'collision' | 'walking' | 'item' | 'itemSounds' | 'action' | 'sounds' | 'contact'

export type PlayerGroups = GroupState<InspectorGroupId>

/** A field that keeps the draft from being saved. */
export type DraftProblem = {
  section: PlayerSection
  fieldId: string
  /** The group that has to be open to show the field. */
  group?: InspectorGroupId
  /** The item that has to be selected to show the field. */
  itemId?: string
}

export function fieldId(name: keyof PlayerConfigForm | `walking-${CollisionField}` | 'animation') {
  return `player-field-${name}`
}

export function storedPlayer(config: PlayerConfig | null, equipment: Equipment | null | undefined): StoredPlayer {
  return { equipment: equipment ?? emptyEquipment, loadout: config?.loadout ?? emptyLoadout }
}

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Only for a draft without problems. */
export function draftToSetup({ form, equipment, loadout }: PlayerDraft, sprite: { id: number; actions: SpriteAction[] }, stored: StoredPlayer): PlayerSetup {
  const config = formToConfig(form, sprite.id)
  if (isSame({ equipment, loadout }, { equipment: stored.equipment, loadout: stored.loadout })) return { playerConfig: config, equipment: null }
  // An action that no item uses is not shown, so its new link to another sprite cannot be repaired. The server would reject it.
  const actionBindings = loadout.actionBindings.filter((binding) => !isNewAndBroken(binding, stored, sprite.actions))
  return { playerConfig: { ...config, loadout: { ...loadout, actionBindings } }, equipment }
}

// ── Problems before saving ─────────────────────────────────────────────────

/** A broken link that was already saved stays allowed, so that another sprite can be tried. A new one must work. */
function isNewAndBroken(binding: ActionBinding, stored: StoredPlayer, actions: SpriteAction[]) {
  return !actions.some(({ id }) => id === binding.spriteActionId)
    && !stored.loadout.actionBindings.some((known) => known.actionSetId === binding.actionSetId && known.spriteActionId === binding.spriteActionId)
}

/** The fields that have to be corrected before saving, in the order of the sections. */
export function draftProblems({ form, equipment, loadout }: PlayerDraft, stored: StoredPlayer, sprite: { actions: SpriteAction[] } | null): DraftProblem[] {
  const problems: DraftProblem[] = []
  if (!sprite) problems.push({ section: 'character', fieldId: fieldId('spriteId') })
  for (const field of Object.keys(collisionErrors(form)) as Array<keyof PlayerConfigForm>) {
    problems.push({ section: 'character', group: 'collision', fieldId: fieldId(field) })
  }
  for (const field of form.walkingArea ? Object.keys(collisionErrors(form.walkingArea)) as CollisionField[] : []) {
    problems.push({ section: 'character', group: 'walking', fieldId: fieldId(`walking-${field}`) })
  }
  if (!sprite) return problems
  const broken = new Set(loadout.actionBindings.filter((binding) => isNewAndBroken(binding, stored, sprite.actions)).map(({ actionSetId }) => actionSetId))
  for (const { id, actionSetId } of equipment.items) {
    if (actionSetId !== null && broken.has(actionSetId)) problems.push({ section: 'items', group: 'action', fieldId: fieldId('animation'), itemId: id })
  }
  return problems
}

// ── Changes of the loadout ─────────────────────────────────────────────────

/** Chooses the animation for an action set. Null removes it. */
export function bindAction(loadout: Loadout, actionSetId: string, spriteActionId: string | null): Loadout {
  const others = loadout.actionBindings.filter((binding) => binding.actionSetId !== actionSetId)
  return { ...loadout, actionBindings: spriteActionId === null ? others : [...others, { actionSetId, spriteActionId }] }
}

/** An item that is not owned any more also leaves its slot. */
export function setOwned(loadout: Loadout, itemId: string, isOwned: boolean): Loadout {
  const others = loadout.ownedItemIds.filter((id) => id !== itemId)
  if (isOwned) return { ...loadout, ownedItemIds: [...others, itemId] }
  const [left, right] = loadout.startingSlots
  return { ...loadout, ownedItemIds: others, startingSlots: [left === itemId ? null : left, right === itemId ? null : right] }
}

/** Puts an owned item into a slot. If it is in the other slot, both change places, as in the game. */
export function setSlot(loadout: Loadout, slot: 0 | 1, itemId: string | null): Loadout {
  const [left, right] = loadout.startingSlots
  const [current, other] = slot === 0 ? [left, right] : [right, left]
  const nextOther = itemId !== null && other === itemId ? current : other
  return { ...loadout, startingSlots: slot === 0 ? [itemId, nextOther] : [nextOther, itemId] }
}
