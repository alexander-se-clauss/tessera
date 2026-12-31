import type { Inventory } from './PlayerState'
import type { Direction } from './PlayerEntity'
import type { ResetMoment } from './ObjectLifecycle'
import type { RunOutcome } from './types'

/** A placed object as it is in the game right now. */
export type ObservedObject = {
  id: string
  /** Its cell. A block that slides is in the old one until it arrives. */
  x: number
  y: number
  /** The current state, or null for an object without states. */
  stateId: string | null
  /** Whether it is there for the player. An absent or hidden object is not. */
  isPresent: boolean
  canBePushed: boolean
}

/** On the way to another place: loading, sliding over a border, or in the fade of a warp. */
export type Travel = 'loading' | 'sliding' | 'warping'

/**
 * What can be seen of a running game, as plain data. It is a copy: it does not change with the game, and changing it
 * does not change the game.
 */
export type GameObservation = {
  mapId: number
  travel: Travel | null
  /** The end of the run, until a respawn. */
  outcome: RunOutcome['kind'] | null
  /** The position of the walking area in the pixels of the map, and the cell of its center. */
  player: { x: number; y: number; cell: { x: number; y: number }; direction: Direction; halfHearts: number; rupees: Inventory['rupees'] }
  /** All maps that were loaded so far, by ID, with their objects in the order in which they lie on each other. */
  objectsByMap: Record<number, ObservedObject[]>
  /** The cells of the current map that objects block, as "x,y", row by row. */
  solidCells: string[]
}

/** Something that happened in the game. The engine reports it at once, so the order is the one of the rules. */
export type GameEvent =
  /** From an object or an event, before anything reacts to it. */
  | { type: 'triggerSent'; triggerId: string }
  /** Collected or destroyed. */
  | { type: 'objectRemoved'; mapId: number; objectId: string }
  /** Back to how they were placed. */
  | { type: 'objectsReset'; mapId: number; moment: ResetMoment; objectIds: string[] }
  | { type: 'mapEntered'; mapId: number }
  | { type: 'runEnded'; outcome: RunOutcome['kind'] }
