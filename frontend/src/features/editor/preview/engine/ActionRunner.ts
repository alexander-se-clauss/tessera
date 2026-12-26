import type { ResolvedAction, ResolvedActionStep } from '../../model/itemActions'

type Run<Action> = {
  action: Action
  index: number
  /** Milliseconds since the current step started. */
  elapsed: number
}

/**
 * Runs one action of an actor at a time, on the time of the simulation. The action was resolved when it started, so later
 * changes of the facing, the slots or the items do not change it.
 */
export class ActionRunner<Action extends ResolvedAction = ResolvedAction> {
  private run: Run<Action> | null = null

  get isRunning(): boolean {
    return this.run !== null
  }

  get action(): Action | null {
    return this.run?.action ?? null
  }

  get step(): ResolvedActionStep | null {
    return this.run ? this.run.action.steps[this.run.index] : null
  }

  /** Does nothing while another action runs. The first step is reported by the next `update`. */
  start(action: Action): boolean {
    if (this.run || action.steps.length === 0) return false
    this.run = { action, index: 0, elapsed: 0 }
    return true
  }

  /**
   * Calls `onStep` once for every step that was active in this time, also if a long frame passes several. It can cancel the
   * action. Returns the seconds that are left after the end of the action.
   */
  update(dt: number, onStep?: (step: ResolvedActionStep, action: Action) => void): number {
    const { run } = this
    if (!run) return dt
    const { steps } = run.action
    run.elapsed += dt * 1000
    onStep?.(steps[run.index], run.action)
    // The small tolerance hides rounding errors of the summed frame times.
    while (this.run === run && run.elapsed >= steps[run.index].duration - 1e-6) {
      run.elapsed -= steps[run.index].duration
      if (run.index === steps.length - 1) {
        this.run = null
        return Math.max(0, run.elapsed / 1000)
      }
      run.index += 1
      onStep?.(steps[run.index], run.action)
    }
    return 0
  }

  cancel(): void {
    this.run = null
  }
}
