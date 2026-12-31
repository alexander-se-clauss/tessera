import { type ContactReactions, isDestructible, responseTo } from '../../model/contactReactions'
import type { Rect } from '../../model/itemActions'
import { currentStateDef } from '../../model/objectSolidity'
import type { MapObject } from '../../model/types'
import { type ObjectTypes, typeOfObject } from './mapObjects'
import type { ActionContact } from './Strike'

type ResponseEffects = {
  /** Goes directly to a state. Returns false if the object does not have the state or is already in it. */
  switchState: (object: MapObject, stateId: string, cause: 'action' | 'defeat') => boolean
  remove: (object: MapObject) => void
  /** Where the object is, in the pixels of the map. */
  boundsOf: (object: MapObject) => Rect
  /**
   * An item action has destroyed the object. Called once until `restore`, after the object is in its outcome or gone.
   * The bounds are from before that.
   */
  onDestroyed: (object: MapObject, bounds: Rect) => void
}

/** "damaged": the object lost hit points and is still there as before. "none": the contact has no effect. */
export type ContactResult = 'damaged' | 'changed' | 'none'

/**
 * What an object does when an action reaches it. Only the contact tag decides, not the item, the slot or the actor.
 * The hit points belong to the placed objects and exist only here, so the project is never changed.
 */
export class ContactResponses {
  /** Only of objects that were damaged. All others have the hit points of their tile. */
  private hitPoints = new WeakMap<MapObject, number>()
  /** Objects whose destruction is already reported, also if something has brought them back since then. */
  private readonly destroyed = new WeakSet<MapObject>()
  private readonly objectTypes: ObjectTypes
  private readonly effects: ResponseEffects

  constructor(objectTypes: ObjectTypes, effects: ResponseEffects) {
    this.objectTypes = objectTypes
    this.effects = effects
  }

  respond({ target, contactTag, damage }: Pick<ActionContact, 'target' | 'contactTag' | 'damage'>): ContactResult {
    const objectType = typeOfObject(target, this.objectTypes)
    const reactions = objectType?.config.contactReactions
    if (!reactions) return 'none'
    const response = responseTo(reactions, contactTag)
    switch (response.type) {
      case 'ignore':
        return 'none'
      case 'switch_state':
        return this.effects.switchState(target, response.stateId, 'action') ? 'changed' : 'none'
      case 'damage': {
        if (damage <= 0 || !this.canBeDestroyed(target, reactions)) return 'none'
        const left = (this.hitPoints.get(target) ?? reactions.hitPoints) - damage
        if (left > 0) {
          this.hitPoints.set(target, left)
          return 'damaged'
        }
        this.destroy(target, reactions)
        return 'changed'
      }
      case 'destroy':
        if (!this.canBeDestroyed(target, reactions)) return 'none'
        this.destroy(target, reactions)
        return 'changed'
    }
  }

  /** Gives the object all hit points again. */
  reset(object: MapObject): void {
    this.hitPoints.delete(object)
  }

  /** For an object that is back to how it was placed. Its next destruction counts again. */
  restore(object: MapObject): void {
    this.reset(object)
    this.destroyed.delete(object)
  }

  /** What is left of a destroyed object cannot be destroyed again. */
  private canBeDestroyed(object: MapObject, reactions: ContactReactions): boolean {
    const { defeatStateId } = reactions
    const isLeftOver = defeatStateId !== null && currentStateDef(object, typeOfObject(object, this.objectTypes))?.id === defeatStateId
    return isDestructible(reactions) && !isLeftOver
  }

  private destroy(object: MapObject, { defeatStateId }: ContactReactions): void {
    // It starts with all hit points if something brings it back.
    this.reset(object)
    const bounds = this.effects.boundsOf(object)
    if (defeatStateId === null || !this.effects.switchState(object, defeatStateId, 'defeat')) this.effects.remove(object)
    if (this.destroyed.has(object)) return
    this.destroyed.add(object)
    this.effects.onDestroyed(object, bounds)
  }
}
