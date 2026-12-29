import { ruledTransitions } from '../../model/objectTransitions'
import type { MapObject } from '../../model/types'
import { isPresent, type ObjectTypes, occupiesCell, typeOfObject } from './mapObjects'
import type { ObjectTriggers } from './objectTriggers'
import { readStringProperty } from './readProperty'

type InteractionInput = {
  objects: MapObject[]
  objectTypes: ObjectTypes
  /** The cell in front of the player. */
  cell: { x: number; y: number }
}

type InteractionEffects = {
  triggers: Pick<ObjectTriggers, 'runTransition' | 'sendFromEmitter'>
  /** Runs the event in the cell. */
  useEvent: () => void
  collect: (object: MapObject) => void
  /** Gives the loot of an object that stays on the map, such as a chest. */
  loot: (object: MapObject) => void
  /** After a change that can make an object solid or passable. */
  onObjectsChanged: () => void
  send: (triggerId: string | null | undefined) => void
  /** An object without own states was switched. */
  onSwitch?: () => void
  /** Shows a text to the player. */
  say: (text: string) => void
}

/** What the action key does: it uses the topmost usable object in the cell, else the event. */
export function interact({ objects, objectTypes, cell }: InteractionInput, effects: InteractionEffects): void {
  const object = [...objects].reverse().find((candidate) => (
    occupiesCell(candidate, objectTypes, cell.x, cell.y) && isUsable(candidate, objectTypes)
  ))
  if (!object) {
    effects.useEvent()
    return
  }

  const result = effects.triggers.runTransition(object, 'on_interact')
  if (result === 'locked') return
  if (result === 'started') {
    if (object.properties.interaction?.type === 'collect') effects.loot(object)
  } else if (result === 'none') {
    if (object.properties.interaction) activateObject(object, effects)
    else if (object.properties.emitter?.condition !== 'on_interact') effects.useEvent()
  }
  effects.triggers.sendFromEmitter(object, 'on_interact')
}

function isUsable(object: MapObject, objectTypes: ObjectTypes): boolean {
  if (!isPresent(object, objectTypes)) return false
  const { interaction, emitter } = object.properties
  return interaction != null || emitter?.condition === 'on_interact' ||
    ruledTransitions(object, typeOfObject(object, objectTypes)).some(({ condition }) => condition === 'on_interact')
}

function activateObject(object: MapObject, { collect, onObjectsChanged, onSwitch, send, say }: InteractionEffects): void {
  const { properties } = object
  const { interaction } = properties
  switch (interaction?.type) {
    case 'collect':
      collect(object)
      break
    case 'toggle_state':
      if (!interaction.targetState) break
      if (properties.currentState !== interaction.targetState) onSwitch?.()
      properties.currentState = interaction.targetState
      onObjectsChanged()
      send(readStringProperty(properties, 'firesTriggerId') ?? interaction.triggerId)
      break
    case 'talk': {
      const dialogue = readStringProperty(properties, 'dialogue')
      if (dialogue) say(dialogue)
      break
    }
    case 'trigger':
      onSwitch?.()
      send(interaction.triggerId)
      break
  }
}
