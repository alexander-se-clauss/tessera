import type { ResetBehavior } from './types'

/** What runs an event: the action key in front of it, or the player who enters its cell. */
export type EventActivation = 'on_interact' | 'on_enter'

type EventProperties = Record<string, unknown>

/** Older events have no activation. They run with the action key. */
export function eventActivation({ activation }: EventProperties): EventActivation {
  return activation === 'on_enter' ? 'on_enter' : 'on_interact'
}

/** Whether the event runs only once, until it is reset. */
export function isOneTimeEvent({ oneTime }: EventProperties): boolean {
  return oneTime === true
}

/** When a one-time event can run again. */
export function eventResetBehavior({ resetBehavior }: EventProperties): ResetBehavior {
  return resetBehavior === 'on_room_exit' || resetBehavior === 'on_group_exit' || resetBehavior === 'on_respawn' ? resetBehavior : 'never'
}
