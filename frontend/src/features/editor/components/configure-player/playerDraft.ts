import { emptyEquipment, emptyLoadout, type Equipment, type Item, type Loadout } from '../../model/equipment'
import type { ActionBinding, ItemActionProblem } from '../../model/itemActions'
import type { SpriteAction } from '../../model/spriteActions'
import type { PlayerConfig } from '../../model/types'
import { collisionErrors, formToConfig, type PlayerConfigForm } from './playerConfigForm'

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

/** A field that keeps the draft from being saved. */
export type DraftProblem = {
  section: PlayerSection
  fieldId: string
  /** The item that has to be selected to show the field. */
  itemId?: string
}

export function fieldId(name: keyof PlayerConfigForm | 'animation') {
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

// ── Links between items and the sprite ─────────────────────────────────────

export type ItemProblem = ItemActionProblem | 'missing_action_set'

/** Why an item can do nothing with this sprite in any direction, or null if it can. */
export function itemProblem(item: Item, { equipment, loadout }: Pick<PlayerDraft, 'equipment' | 'loadout'>, actions: SpriteAction[]): ItemProblem | null {
  if (!equipment.actionSets.some(({ id }) => id === item.actionSetId)) return 'missing_action_set'
  const binding = loadout.actionBindings.find(({ actionSetId }) => actionSetId === item.actionSetId)
  if (!binding) return 'missing_binding'
  return actions.some(({ id }) => id === binding.spriteActionId) ? null : 'missing_sprite_action'
}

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
    problems.push({ section: 'character', fieldId: fieldId(field) })
  }
  if (!sprite) return problems
  const broken = new Set(loadout.actionBindings.filter((binding) => isNewAndBroken(binding, stored, sprite.actions)).map(({ actionSetId }) => actionSetId))
  for (const { id, actionSetId } of equipment.items) {
    if (actionSetId !== null && broken.has(actionSetId)) problems.push({ section: 'items', fieldId: fieldId('animation'), itemId: id })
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
