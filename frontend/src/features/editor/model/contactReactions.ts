import type { ResetBehavior } from './types'
import type { VisualEffect } from './visualEffects'

/** How an object reacts to an item action with this contact tag. */
export type ContactResponse = { contactTag: string } & (
  | { type: 'ignore' }
  | { type: 'damage' }
  /** Destroys at once, whatever the damage and the hit points are. */
  | { type: 'destroy' }
  /** Changes the state at once, without damage. */
  | { type: 'switch_state'; stateId: string }
)

/** Set for a tile, like its states, so all objects of the tile share them. The hit points that are left belong to each object. */
export type ContactReactions = {
  /** Missing in older projects. Use `isDestructible`. */
  destructible?: boolean
  /** Hit points at the start. All responses with damage take from the same ones. */
  hitPoints: number
  /** The state after the destruction. Without one, nothing is left of the object. */
  defeatStateId: string | null
  /** When objects of a destructible tile are back. Missing in older projects. Use `tileResetBehavior`. */
  resetBehavior?: ResetBehavior
  /** Is shown once where an object was destroyed. Missing means no effect. */
  destructionEffect?: VisualEffect | null
  /** Tags that are not listed are ignored. */
  responses: ContactResponse[]
}

export const MAX_HIT_POINTS = 999
export const MAX_TAG_LENGTH = 120

export const noReactions: ContactReactions = { hitPoints: 1, defeatStateId: null, responses: [] }

/** Before the setting existed, every tile that took damage could be destroyed. */
export function isDestructible({ destructible, responses }: ContactReactions): boolean {
  return destructible ?? responses.some(({ type }) => type === 'damage')
}

export function responseTo(reactions: ContactReactions | undefined, contactTag: string): ContactResponse {
  return reactions?.responses.find((response) => response.contactTag === contactTag) ?? { contactTag, type: 'ignore' }
}

/** For a state that is deleted: nothing refers to it anymore. A destroyed object is then removed. */
export function withoutState(reactions: ContactReactions, stateId: string): ContactReactions {
  return {
    ...reactions,
    defeatStateId: reactions.defeatStateId === stateId ? null : reactions.defeatStateId,
    responses: reactions.responses.map((response) => (
      response.type === 'switch_state' && response.stateId === stateId ? { contactTag: response.contactTag, type: 'ignore' } : response
    )),
  }
}

/** The first tag of the project without a response, else a new one. */
export function nextContactTag({ responses }: ContactReactions, projectTags: string[]): string {
  const isFree = (tag: string) => !responses.some(({ contactTag }) => contactTag === tag)
  const known = projectTags.find(isFree)
  if (known) return known
  for (let number = 1; ; number += 1) {
    if (isFree(`tag ${number}`)) return `tag ${number}`
  }
}
