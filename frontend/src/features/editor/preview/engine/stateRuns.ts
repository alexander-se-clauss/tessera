import { currentStateDef } from '../../model/objectSolidity'
import { ruledTransitions } from '../../model/objectTransitions'
import type { ItemRequirement, MapObject, ObjectStateTransition, ObjectStateTransitionCondition, ObjectType, TransitionRule } from '../../model/types'
import type { StateChange } from './worldSounds'

const SECONDS_PER_STEP = 0.15

/** The objects and events that already reacted to the same cause. Each reacts only once, so trigger cycles end. */
export type TriggerChain = Set<string>

type RuledTransition = ObjectStateTransition & TransitionRule

type StateRun = {
  object: MapObject
  objectType: ObjectType
  condition: ObjectStateTransitionCondition
  visited: Set<string>
  /** Items that this run already used. They are needed only once. */
  usedItems: Set<string>
  chain: TriggerChain
  /** Seconds until the next step. */
  wait: number
}

type StateRunEvents = {
  /** Whether the player has the item. Uses it up if `consume` is set. */
  useItem: (requirement: ItemRequirement) => boolean
  /** An object has its next state. */
  onChange?: (change: StateChange) => void
  /** After every step. */
  onStep: () => void
  /** Once after the last step. Can start other runs. */
  onEnd: (object: MapObject, chain: TriggerChain) => void
}

/** "locked": there is a transition, but the player does not have the required item. */
export type StartResult = 'started' | 'locked' | 'none'

/**
 * Objects on their way through their transitions. The first step is immediate, and the others follow by themselves.
 * A run ends when no transition with its condition leads to a state that is new in this run.
 */
export class StateRuns {
  private runs: StateRun[] = []
  private readonly events: StateRunEvents

  constructor(events: StateRunEvents) {
    this.events = events
  }

  isRunning(object: MapObject): boolean {
    return this.runs.some((run) => run.object === object)
  }

  /** Starts a run if the current state has a matching transition. */
  start(object: MapObject, objectType: ObjectType | undefined, condition: ObjectStateTransitionCondition, chain: TriggerChain): StartResult {
    const state = currentStateDef(object, objectType)
    if (!objectType || !state || chain.has(object.id) || this.isRunning(object)) return 'none'
    const run: StateRun = { object, objectType, condition, visited: new Set([state.id]), usedItems: new Set(), chain, wait: 0 }
    if (!this.nextTransition(run)) return candidates(run).length > 0 ? 'locked' : 'none'
    chain.add(object.id)
    this.runs.push(run)
    this.step(run)
    return 'started'
  }

  update(dt: number): void {
    for (const run of [...this.runs]) {
      run.wait -= dt
      // The small tolerance hides rounding errors of the summed frame times.
      while (run.wait <= 1e-9 && this.runs.includes(run)) this.step(run)
    }
  }

  /** Brings all objects to their last state at once, also those that react to it. */
  finish(): void {
    while (this.runs.length > 0) this.step(this.runs[0])
  }

  cancel(object: MapObject): void {
    this.runs = this.runs.filter((run) => run.object !== object)
  }

  private step(run: StateRun): void {
    const transition = this.nextTransition(run)
    if (transition) {
      const { requirement, toStateId } = transition
      const usedItem = requirement && !run.usedItems.has(itemKey(requirement)) ? requirement : undefined
      if (usedItem) {
        this.events.useItem(usedItem)
        run.usedItems.add(itemKey(usedItem))
      }
      run.object.properties.currentState = toStateId
      this.events.onChange?.({ object: run.object, fromStateId: transition.fromStateId, toStateId, cause: run.condition, usedItem, isContinued: run.visited.size > 1 })
      run.visited.add(toStateId)
      run.wait += SECONDS_PER_STEP
      this.events.onStep()
      if (this.nextTransition(run)) return
    }
    this.cancel(run.object)
    this.events.onEnd(run.object, run.chain)
  }

  private nextTransition(run: StateRun): RuledTransition | undefined {
    return candidates(run).find(({ requirement }) => (
      !requirement || run.usedItems.has(itemKey(requirement)) || this.events.useItem({ ...requirement, consume: false })
    ))
  }
}

/** The transitions from the current state to states that are new in this run. */
function candidates({ object, objectType, condition, visited }: StateRun): RuledTransition[] {
  const { stateDefs = [] } = objectType.config
  const current = currentStateDef(object, objectType)?.id
  return ruledTransitions(object, objectType).filter((transition) => (
    transition.condition === condition &&
    transition.fromStateId === current &&
    !visited.has(transition.toStateId) &&
    stateDefs.some((state) => state.id === transition.toStateId)
  ))
}

function itemKey({ item, itemId }: ItemRequirement): string {
  return `${item}:${itemId ?? ''}`
}
