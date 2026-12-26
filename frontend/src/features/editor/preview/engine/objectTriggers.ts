import { currentStateDef } from '../../model/objectSolidity'
import { listenedTriggerIds } from '../../model/triggerIds'
import type { ItemRequirement, MapObject, ObjectStateTransitionCondition, TriggerCondition, TriggerListener } from '../../model/types'
import { isComplete } from './completion'
import { type ObjectTypes, typeOfObject } from './mapObjects'
import { readStringProperty } from './readProperty'
import { type StartResult, StateRuns, type TriggerChain } from './stateRuns'

type TriggerEffects = {
  /** Whether the player has the item. Uses it up if `consume` is set. */
  useItem: (requirement: ItemRequirement) => boolean
  /** After every change that can make an object solid or passable. */
  onObjectsChanged: () => void
  /** A hidden object is visible now. */
  onAppear: (object: MapObject) => void
  /** Sends a trigger to the objects of the current map, which means that `receive` is called with them. */
  send: (triggerId: string | null | undefined, chain?: TriggerChain) => void
}

/** How objects react to triggers and to being touched, used or pushed: their state changes and the triggers that they send. */
export class ObjectTriggers {
  private readonly objectTypes: ObjectTypes
  private readonly effects: TriggerEffects
  private readonly runs: StateRuns
  /** The triggers that listeners have received while they wait for others. */
  private readonly received = new WeakMap<MapObject, Set<string>>()

  constructor(objectTypes: ObjectTypes, effects: TriggerEffects) {
    this.objectTypes = objectTypes
    this.effects = effects
    this.runs = new StateRuns({
      useItem: effects.useItem,
      onStep: effects.onObjectsChanged,
      onEnd: (object, chain) => this.sendFromEmitter(object, 'on_state_change', chain),
    })
  }

  /** Continues the transitions that take several steps. */
  update(dt: number): void {
    this.runs.update(dt)
  }

  /** Brings all objects to their last state at once. */
  finish(): void {
    this.runs.finish()
  }

  /** Stops the transitions of an object, without a trigger. */
  cancel(object: MapObject): void {
    this.runs.cancel(object)
  }

  /** For an object that is back to how it was placed. It also waits for all of its triggers again. */
  reset(object: MapObject): void {
    this.cancel(object)
    this.received.delete(object)
  }

  touch(object: MapObject): void {
    if (this.runTransition(object, 'on_touched') !== 'locked') this.sendFromEmitter(object, 'on_touched')
  }

  /** For an object that has arrived in the cell to which it was pushed. */
  push(object: MapObject): void {
    const { emitter, interaction } = object.properties
    const triggerId = (emitter?.condition === 'on_pushed' && emitter.triggerId)
      || (readStringProperty(object.properties, 'firesTriggerId') ?? readStringProperty(interaction, 'triggerId'))
    if (this.runTransition(object, 'on_pushed') !== 'locked') this.effects.send(triggerId)
  }

  /** "running": a run that has already started continues. */
  runTransition(object: MapObject, condition: ObjectStateTransitionCondition, chain: TriggerChain = new Set()): StartResult | 'running' {
    if (this.runs.isRunning(object)) return 'running'
    return this.runs.start(object, typeOfObject(object, this.objectTypes), condition, chain)
  }

  sendFromEmitter(object: MapObject, condition: TriggerCondition, chain?: TriggerChain): void {
    const { emitter } = object.properties
    if (emitter?.condition === condition) this.effects.send(emitter.triggerId, chain)
  }

  /** Lets the objects react that waited only for this trigger, in their order. */
  receive(triggerId: string | null | undefined, objects: MapObject[], chain: TriggerChain = new Set()): void {
    if (!triggerId) return

    for (const object of objects) {
      const { listener } = object.properties
      if (listener && listenedTriggerIds(listener).includes(triggerId)) {
        if (this.hasReceivedAll(object, listener, triggerId)) this.reactAsListener(object, listener, chain)
      } else if (readStringProperty(object.properties, 'respondsToTriggerId') === triggerId) this.reactWithoutStates(object)
    }
  }

  /** A complete set is used up at once, whatever the reaction is. The next one needs all triggers again. */
  private hasReceivedAll(object: MapObject, listener: TriggerListener, triggerId: string): boolean {
    const received = (this.received.get(object) ?? new Set()).add(triggerId)
    const isReady = isComplete(listenedTriggerIds(listener), (id) => received.has(id))
    if (isReady) this.received.delete(object)
    else this.received.set(object, received)
    return isReady
  }

  /** The object spawns, or an object with states goes to the target state or follows its transitions. */
  private reactAsListener(object: MapObject, { spawns, targetStateId }: TriggerListener, chain: TriggerChain): void {
    if (spawns) {
      this.appear(object)
      return
    }
    if (targetStateId) {
      if (typeOfObject(object, this.objectTypes)?.config.isStateful) {
        this.changeState(object, targetStateId, chain)
        return
      }
    } else if (this.runTransition(object, 'on_trigger', chain) !== 'none') {
      return
    }

    this.reactWithoutStates(object)
  }

  /** Goes directly to a state of the object, also from the middle of its transitions. Returns whether the state is new. */
  switchState(object: MapObject, toStateId: string): boolean {
    const { isStateful, stateDefs = [] } = typeOfObject(object, this.objectTypes)?.config ?? {}
    if (!isStateful || !stateDefs.some(({ id }) => id === toStateId)) return false
    this.cancel(object)
    return this.changeState(object, toStateId, new Set())
  }

  /** Goes directly to a state. */
  private changeState(object: MapObject, toStateId: string, chain: TriggerChain): boolean {
    if (chain.has(object.id) || this.runs.isRunning(object)) return false
    if (currentStateDef(object, typeOfObject(object, this.objectTypes))?.id === toStateId) return false

    chain.add(object.id)
    object.properties.currentState = toStateId
    this.effects.onObjectsChanged()
    this.sendFromEmitter(object, 'on_state_change', chain)
    return true
  }

  /** The object appears and is not solid any more. */
  private reactWithoutStates(object: MapObject): void {
    const { properties } = object
    if (properties.interaction?.type === 'toggle_state' && properties.interaction.targetState) {
      properties.currentState = properties.interaction.targetState
    }
    this.appear(object)
    properties.solidOverride = false
    this.effects.onObjectsChanged()
  }

  /** Does nothing if the object is already there. */
  private appear(object: MapObject): void {
    if (object.properties.visible !== false) return
    object.properties.visible = true
    this.effects.onAppear(object)
  }
}
