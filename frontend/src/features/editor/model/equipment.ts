import type { ActionBehavior, ActionBinding, ActionSet } from './itemActions'
import type { ProjectSounds } from './soundCues'
import type { SpriteFrame } from './sprite'
import type { SpriteAction } from './spriteActions'

/** An item that the project defines. Pickups refer to it by its ID, which never changes. The name is only shown. */
export type Item = {
  id: string
  name: string
  /** For the menu. It has nothing to do with the art that is held during an action. */
  icon: { spriteId: number; frame: SpriteFrame } | null
  actionSetId: string | null
  /** The player can swim while it owns the item, in any slot or none. Off if it is missing. */
  grantsSwimming?: boolean | null
  /** Replaces sounds of the project. */
  sounds?: ProjectSounds | null
}

export type Equipment = {
  /** Sent back unchanged when saving, so that the server recognizes outdated data. */
  revision: number
  items: Item[]
  actionSets: ActionSet[]
}

export type StartingSlots = [string | null, string | null]

/** What the player has at the start, and which animations of the player sprite belong to the action sets. */
export type Loadout = {
  actionBindings: ActionBinding[]
  ownedItemIds: string[]
  startingSlots: StartingSlots
}

export const emptyEquipment: Equipment = { revision: 0, items: [], actionSets: [] }
export const emptyLoadout: Loadout = { actionBindings: [], ownedItemIds: [], startingSlots: [null, null] }

/** IDs of steps that have a contact area, but no longer exist in the animation. Their areas have to be assigned again. */
export function deletedContactSteps({ behavior }: { behavior: Pick<ActionBehavior, 'contactAreas'> }, action: SpriteAction): string[] {
  const stepIds = new Set(Object.values(action.sequences).flatMap((sequence) => (
    'steps' in sequence ? sequence.steps.map((step) => step.id) : []
  )))
  return Object.keys(behavior.contactAreas).filter((stepId) => !stepIds.has(stepId))
}
