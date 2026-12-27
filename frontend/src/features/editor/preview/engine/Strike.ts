import { contactWorldRect, type Rect, type ResolvedAction, type ResolvedActionStep } from '../../model/itemActions'
import type { Facing } from '../../model/spriteActions'
import type { MapObject } from '../../model/types'
import { type Point, type Reach, type ReachableActor, type ReachSource, type ReachWorld, resolveReach } from './actionReach'

/** An action has reached something. What the target does is decided elsewhere, by the tag. */
type Contact<Target> = {
  /** The object that acts, or null for the player. */
  sourceId: string | null
  target: Target
  /** The direction of the strike. */
  facing: Facing
  contactTag: string
  damage: number
  point: Point
}

export type ActionContact = Contact<MapObject> & {
  /** Whether the target blocks what is behind it. */
  isSolid: boolean
}

export type ActorContact<Target extends ReachableActor> = Contact<Target>

export type StrikeSource = Omit<ReachSource, 'facing'> & {
  /** The upper left corner of the base frame in world pixels. */
  origin: Point
}

/** One use of a `directional_contact`, by an item or in an attack. It reaches each target only once, however many steps have an active area. */
export class Strike<Target extends ReachableActor = ReachableActor> {
  readonly contacts: ActionContact[] = []
  readonly actorContacts: Array<ActorContact<Target>> = []
  /** The area of the last step in world pixels, as it was authored. Null if it had none. */
  area: Rect | null = null
  /** What the last step reached, or null if it had no active area. */
  reach: Reach<Target> | null = null

  /** Returns the targets that this strike has not reached before. */
  activate(step: ResolvedActionStep, { facing, behavior }: ResolvedAction, source: StrikeSource, world: ReachWorld<Target>): { objects: ActionContact[]; actors: Array<ActorContact<Target>> } {
    this.area = contactWorldRect(step, source.origin)
    this.reach = this.area && resolveReach({ id: source.id, box: source.box, ground: source.ground, facing }, this.area, world)
    const strike = { sourceId: source.id, facing, contactTag: behavior.contactTag, damage: behavior.damage }
    const objects = (this.reach?.objects ?? [])
      .filter(({ target }) => !this.contacts.some((contact) => contact.target.id === target.id))
      .map((reached) => ({ ...reached, ...strike }))
    const actors = (this.reach?.actors ?? [])
      .filter(({ target }) => !this.actorContacts.some((contact) => contact.target === target))
      .map((reached) => ({ ...reached, ...strike }))
    this.contacts.push(...objects)
    this.actorContacts.push(...actors)
    return { objects, actors }
  }
}
