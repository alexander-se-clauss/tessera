import { ruledTransitions } from '../../model/objectTransitions'
import type { ItemRequirement, MapEvent, MapObject } from '../../model/types'
import { isPresent, type ObjectTypes, occupiesCell, typeOfObject } from './mapObjects'
import type { ObjectTriggers } from './objectTriggers'
import { readStringProperty } from './readProperty'

type InteractionInput = {
  objects: MapObject[]
  objectTypes: ObjectTypes
  events: MapEvent[]
  /** The cell in front of the player. */
  cell: { x: number; y: number }
}

type InteractionEffects = {
  triggers: Pick<ObjectTriggers, 'runTransition' | 'sendFromEmitter'>
  /** Whether the player has the amount of the item. Uses it up if `consume` is set. */
  useItem: (requirement: ItemRequirement, amount: number) => boolean
  collect: (object: MapObject) => void
  /** Gives the loot of an object that stays on the map, such as a chest. */
  loot: (object: MapObject) => void
  /** After a change that can make an object solid or passable. */
  onObjectsChanged: () => void
  send: (triggerId: string | null | undefined) => void
  /** Shows a text to the player. */
  say: (text: string) => void
}

/** What the action key does: it uses the topmost usable object in the cell, else the topmost event. */
export function interact({ objects, objectTypes, events, cell }: InteractionInput, effects: InteractionEffects): void {
  const event = [...events].reverse().find(({ x, y }) => x === cell.x && y === cell.y)
  const object = [...objects].reverse().find((candidate) => (
    occupiesCell(candidate, objectTypes, cell.x, cell.y) && isUsable(candidate, objectTypes)
  ))
  if (!object) {
    activateEvent(event, effects)
    return
  }

  const result = effects.triggers.runTransition(object, 'on_interact')
  if (result === 'locked') return
  if (result === 'started') {
    if (object.properties.interaction?.type === 'collect') effects.loot(object)
  } else if (result === 'none') {
    if (object.properties.interaction) activateObject(object, effects)
    else if (object.properties.emitter?.condition !== 'on_interact') activateEvent(event, effects)
  }
  effects.triggers.sendFromEmitter(object, 'on_interact')
}

function isUsable(object: MapObject, objectTypes: ObjectTypes): boolean {
  if (!isPresent(object, objectTypes)) return false
  const { interaction, emitter } = object.properties
  return interaction != null || emitter?.condition === 'on_interact' ||
    ruledTransitions(object, typeOfObject(object, objectTypes)).some(({ condition }) => condition === 'on_interact')
}

function activateObject(object: MapObject, { collect, onObjectsChanged, send, say }: InteractionEffects): void {
  const { properties } = object
  const { interaction } = properties
  switch (interaction?.type) {
    case 'collect':
      collect(object)
      break
    case 'toggle_state':
      if (!interaction.targetState) break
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
      send(interaction.triggerId)
      break
  }
}

/** Only events with an item or a trigger have an effect. */
function activateEvent(event: MapEvent | undefined, effects: InteractionEffects): void {
  const interaction = event?.properties.interaction as Record<string, unknown> | undefined
  if (!event || !interaction) return

  if (interaction.type === 'item') {
    const requirement = {
      item: typeof interaction.itemType === 'string' ? interaction.itemType : '',
      itemId: readStringProperty(interaction, 'itemId') ?? undefined,
      consume: interaction.consume !== false,
    }
    if (!effects.useItem(requirement, typeof interaction.amount === 'number' ? interaction.amount : 1)) return
  } else if (interaction.type !== 'trigger') {
    return
  }
  effects.send(readStringProperty(interaction, 'triggerId') ?? readStringProperty(event.properties, 'firesTriggerId'))
}
