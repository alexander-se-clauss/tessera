import type { StoryPhase } from '../../model/story'

/**
 * The phase of the story in one run. It belongs to the run and not to a map, so all maps are always in the same one.
 * It lives as long as the engine: a respawn keeps it, and a restart begins again.
 */
export class StoryProgress {
  /** In the order of the story, without the built-in one. */
  private readonly phases: readonly StoryPhase[]
  /** How many named phases have been reached. */
  private reached = 0

  constructor(phases: readonly StoryPhase[]) {
    this.phases = phases
  }

  /** Null in the built-in phase, with which every run starts. */
  get phaseId(): string | null {
    return this.reached === 0 ? null : this.phases[this.reached - 1].id
  }

  /**
   * Goes one phase further if the story is in the expected one, and returns whether it did. So several causes for the
   * same step count once, and one that is out of date or refers to a deleted phase does nothing.
   */
  advanceFrom(expectedId: string | null | undefined): boolean {
    if (expectedId !== this.phaseId || this.reached === this.phases.length) return false
    this.reached += 1
    return true
  }
}
