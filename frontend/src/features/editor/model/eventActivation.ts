import { listenedTriggerIds } from './triggerIds'
import type { ResetBehavior, TriggerListener } from './types'

/**
 * What runs an event: the action key in front of it, the player who enters its cell, the triggers of its `listener`, or
 * the defeat of the last enemy on the map.
 */
export type EventActivation = 'on_interact' | 'on_enter' | 'on_trigger' | 'on_all_defeated'

type EventProperties = Record<string, unknown>

/** New triggers and messages have no activation. They run with the action key. */
export function eventActivation({ activation }: EventProperties): EventActivation {
  return activation === 'on_enter' || activation === 'on_trigger' || activation === 'on_all_defeated' ? activation : 'on_interact'
}

/** The trigger IDs that an event waits for, like an object. Empty for events that something else runs. */
export function eventTriggerIds(properties: EventProperties): string[] {
  return eventActivation(properties) === 'on_trigger' ? listenedTriggerIds(properties.listener as TriggerListener | null | undefined) : []
}

/** Whether the event runs only once, until it is reset. */
export function isOneTimeEvent({ oneTime }: EventProperties): boolean {
  return oneTime === true
}

/** When a one-time event can run again. */
export function eventResetBehavior({ resetBehavior }: EventProperties): ResetBehavior {
  return resetBehavior === 'on_room_exit' || resetBehavior === 'on_group_exit' || resetBehavior === 'on_respawn' ? resetBehavior : 'never'
}
