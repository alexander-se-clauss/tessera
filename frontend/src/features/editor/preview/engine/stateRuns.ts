import { currentStateDef } from '../../model/objectSolidity'
import type { MapObject, ObjectStateTransitionCondition, ObjectType } from '../../model/types'

const SECONDS_PER_STEP = 0.15

/** The objects that already changed because of the same event. Each changes only once, so trigger cycles end. */
export type TriggerChain = Set<string>

type StateRun = {
  object: MapObject
  objectType: ObjectType
  condition: ObjectStateTransitionCondition
  visited: Set<string>
  chain: TriggerChain
  /** Seconds until the next step. */
  wait: number
}

type StateRunEvents = {
  /** After every step. */
  onStep: () => void
  /** Once after the last step. Can start other runs. */
  onEnd: (object: MapObject, chain: TriggerChain) => void
}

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

  /** Starts a run if the current state has a matching transition. Returns whether it did. */
  start(object: MapObject, objectType: ObjectType | undefined, condition: ObjectStateTransitionCondition, chain: TriggerChain): boolean {
    const state = currentStateDef(object, objectType)
    if (!objectType || !state || chain.has(object.id) || this.isRunning(object)) return false
    const run: StateRun = { object, objectType, condition, visited: new Set([state.id]), chain, wait: 0 }
    if (!nextStateId(run)) return false
    chain.add(object.id)
    this.runs.push(run)
    this.step(run)
    return true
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
    const stateId = nextStateId(run)
    if (stateId) {
      run.object.properties.currentState = stateId
      run.visited.add(stateId)
      run.wait += SECONDS_PER_STEP
      this.events.onStep()
      if (nextStateId(run)) return
    }
    this.cancel(run.object)
    this.events.onEnd(run.object, run.chain)
  }
}

function nextStateId({ object, objectType, condition, visited }: StateRun): string | undefined {
  const { stateDefs = [], stateTransitions = [] } = objectType.config
  const current = currentStateDef(object, objectType)?.id
  return stateTransitions.find((transition) => (
    transition.condition === condition &&
    transition.fromStateId === current &&
    !visited.has(transition.toStateId) &&
    stateDefs.some((state) => state.id === transition.toStateId)
  ))?.toStateId
}
