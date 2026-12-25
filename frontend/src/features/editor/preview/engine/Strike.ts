import { contactWorldRect, type ResolvedActionStep, type ResolvedItemAction } from '../../model/itemActions'
import type { Facing } from '../../model/spriteActions'
import type { MapObject } from '../../model/types'
import { type Point, type Reach, type ReachSource, type ReachWorld, resolveReach } from './actionReach'

/** An action has reached an object. What the object does is decided elsewhere, by the tag. */
export type ActionContact = {
  /** The object that acts, or null for the player. */
  sourceId: string | null
  target: MapObject
  /** The direction of the strike. */
  facing: Facing
  contactTag: string
  damage: number
  point: Point
  /** Whether the target blocks what is behind it. */
  isSolid: boolean
}

export type StrikeSource = Omit<ReachSource, 'facing'> & {
  /** The upper left corner of the base frame in world pixels. */
  origin: Point
}

/** One use of a `directional_contact`. It reaches each target only once, however many steps have an active area. */
export class Strike {
  readonly contacts: ActionContact[] = []
  /** What the last step reached, or null if it had no active area. */
  reach: Reach | null = null

  /** Returns the targets that this strike has not reached before. */
  activate(step: ResolvedActionStep, { facing, behavior }: ResolvedItemAction, source: StrikeSource, world: ReachWorld): ActionContact[] {
    const area = contactWorldRect(step, source.origin)
    this.reach = area && resolveReach({ id: source.id, box: source.box, facing }, area, world)
    const added = (this.reach?.objects ?? [])
      .filter(({ target }) => !this.contacts.some((contact) => contact.target.id === target.id))
      .map((reached) => ({ ...reached, sourceId: source.id, facing, contactTag: behavior.contactTag, damage: behavior.damage }))
    this.contacts.push(...added)
    return added
  }
}
