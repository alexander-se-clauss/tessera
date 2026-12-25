import type { ResolvedActionStep, ResolvedItemAction } from '../../model/itemActions'

type Run = {
  /** The item that was used, so that the action can end with it. */
  itemId: string
  action: ResolvedItemAction
  index: number
  /** Milliseconds since the current step started. */
  elapsed: number
}

type OnStep = (step: ResolvedActionStep, action: ResolvedItemAction) => void

/**
 * Runs one action of an actor at a time, on the time of the simulation. The action was resolved when it started, so later
 * changes of the facing, the slots or the items do not change it.
 */
export class ActionRunner {
  private run: Run | null = null

  get isRunning(): boolean {
    return this.run !== null
  }

  get itemId(): string | null {
    return this.run?.itemId ?? null
  }

  get step(): ResolvedActionStep | null {
    return this.run ? this.run.action.steps[this.run.index] : null
  }

  /** Does nothing while another action runs. The first step is reported by the next `update`. */
  start(itemId: string, action: ResolvedItemAction): boolean {
    if (this.run || action.steps.length === 0) return false
    this.run = { itemId, action, index: 0, elapsed: 0 }
    return true
  }

  /** Calls `onStep` once for every step that was active in this time, also if a long frame passes several. It can cancel the action. */
  update(dt: number, onStep?: OnStep): void {
    const { run } = this
    if (!run) return
    const { steps } = run.action
    run.elapsed += dt * 1000
    onStep?.(steps[run.index], run.action)
    // The small tolerance hides rounding errors of the summed frame times.
    while (this.run === run && run.elapsed >= steps[run.index].duration - 1e-6) {
      run.elapsed -= steps[run.index].duration
      if (run.index === steps.length - 1) {
        this.run = null
        return
      }
      run.index += 1
      onStep?.(steps[run.index], run.action)
    }
  }

  cancel(): void {
    this.run = null
  }
}
