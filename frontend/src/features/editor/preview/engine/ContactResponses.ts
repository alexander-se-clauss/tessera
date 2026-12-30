import { responseTo } from '../../model/contactReactions'
import { currentStateDef } from '../../model/objectSolidity'
import type { MapObject } from '../../model/types'
import { type ObjectTypes, typeOfObject } from './mapObjects'
import type { ActionContact } from './Strike'

type ResponseEffects = {
  /** Goes directly to a state. Returns false if the object does not have the state or is already in it. */
  switchState: (object: MapObject, stateId: string, cause: 'action' | 'defeat') => boolean
  remove: (object: MapObject) => void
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
      // TESS-512 adds the destruction to the game.
      case 'destroy':
      case 'ignore':
        return 'none'
      case 'switch_state':
        return this.effects.switchState(target, response.stateId, 'action') ? 'changed' : 'none'
      case 'damage': {
        const { defeatStateId } = reactions
        const isDefeated = defeatStateId !== null && currentStateDef(target, objectType)?.id === defeatStateId
        if (damage <= 0 || isDefeated) return 'none'
        const left = (this.hitPoints.get(target) ?? reactions.hitPoints) - damage
        if (left > 0) {
          this.hitPoints.set(target, left)
          return 'damaged'
        }
        // It starts with all hit points if something brings it back from the defeat.
        this.reset(target)
        if (defeatStateId === null || !this.effects.switchState(target, defeatStateId, 'defeat')) this.effects.remove(target)
        return 'changed'
      }
    }
  }

  /** Gives the object all hit points again. */
  reset(object: MapObject): void {
    this.hitPoints.delete(object)
  }
}
