import { type ActorImages, canShowHeldArt } from '../../model/actionDrawing'
import { attackProblem, resolveAttackAction } from '../../model/enemyAttacks'
import type { ResolvedAction, ResolvedActionStep } from '../../model/itemActions'
import type { SpriteDefinition } from '../../model/sprite'
import type { Facing } from '../../model/spriteActions'
import type { AttackAction, EnemyAttack } from '../../model/types'
import { ActionRunner } from './ActionRunner'
import type { Actor } from './Actor'
import { Strike } from './Strike'

/** What the attacks know about their enemy and the player. */
export interface Attacker {
  /** The side of the enemy on which the player is. */
  side(): Facing
  /** The free distance to the player in tiles, or null if both are not lined up horizontally or vertically. */
  gap(): number | null
  face(direction: Facing): void
  /** An action of the sequence starts. */
  onActionStart?(): void
}

/** Called for every step that was active, with everything that its action has reached so far. */
export type OnAttackStep = (step: ResolvedActionStep, action: ResolvedAction, strike: Strike<Actor>) => void

type Run = {
  attack: EnemyAttack
  /** The entry of the sequence that runs. */
  index: number
  /** Seconds that are left of a pause. */
  pause: number
}

/** Hides rounding errors. */
const EPSILON = 1e-6

/** Chooses the attacks of one enemy and runs their sequences. */
export class EnemyAttacks {
  private readonly attacks: EnemyAttack[]
  private readonly sprite: SpriteDefinition
  private readonly images: ActorImages
  private readonly runner = new ActionRunner()
  private strike = new Strike<Actor>()
  private run: Run | null = null
  /** Seconds until an attack is possible again, by its ID. */
  private readonly cooldowns = new Map<string, number>()

  constructor(attacks: EnemyAttack[], sprite: SpriteDefinition, images: ActorImages) {
    this.attacks = attacks.filter((attack) => attackProblem(attack, sprite.actions) === null)
    this.sprite = sprite
    this.images = images
  }

  get isRunning(): boolean {
    return this.run !== null
  }

  /** Null in a pause. */
  get step(): ResolvedActionStep | null {
    return this.runner.step
  }

  /** Starts the first attack that is possible now. Returns whether there is one. */
  start(attacker: Attacker): boolean {
    if (this.run || this.attacks.length === 0) return false
    const gap = attacker.gap()
    if (gap === null) return false
    const facing = attacker.side()
    const attack = this.attacks.find(({ id, range, sequence }) => (
      gap <= range + EPSILON && !this.cooldowns.has(id) && sequence.every((entry) => entry.type === 'pause' || this.resolve(entry, facing))
    ))
    if (!attack) return false
    this.run = { attack, index: -1, pause: 0 }
    this.startNextEntry(this.run, attacker, 0)
    return true
  }

  /** Continues the sequence and the cooldowns. Returns the seconds that are left after the end of the sequence. */
  update(dt: number, attacker: Attacker, onStep: OnAttackStep): number {
    for (const [id, left] of this.cooldowns) this.coolDown(id, left - dt)
    let rest = dt
    while (this.run && rest > EPSILON) {
      const { run } = this
      if (this.runner.isRunning) {
        rest = this.runner.update(rest, (step, action) => onStep(step, action, this.strike))
        // A strike can end the attack, because the player respawns.
        if (this.run !== run || this.runner.isRunning) return 0
      } else {
        const waited = Math.min(run.pause, rest)
        run.pause -= waited
        rest -= waited
        if (run.pause > EPSILON) return 0
      }
      this.startNextEntry(run, attacker, rest)
    }
    return rest
  }

  cancel(): void {
    this.run = null
    this.runner.cancel()
  }

  /** The sequence also ends if the player is now on a side for which the next action has no steps. */
  private startNextEntry(run: Run, attacker: Attacker, rest: number): void {
    run.index += 1
    const entry = run.attack.sequence.at(run.index)
    if (entry?.type === 'pause') {
      run.pause = entry.duration / 1000
      return
    }
    const action = entry && this.resolve(entry, attacker.side())
    if (!action) {
      this.run = null
      this.coolDown(run.attack.id, run.attack.cooldown / 1000 - rest)
      return
    }
    attacker.face(action.facing)
    this.strike = new Strike()
    if (this.runner.start(action)) attacker.onActionStart?.()
  }

  private coolDown(attackId: string, seconds: number): void {
    if (seconds > EPSILON) this.cooldowns.set(attackId, seconds)
    else this.cooldowns.delete(attackId)
  }

  private resolve(entry: AttackAction, facing: Facing): ResolvedAction | null {
    const { actions, baseFrameWidth, baseFrameHeight } = this.sprite
    const baseFrame = { width: baseFrameWidth, height: baseFrameHeight }
    const resolved = resolveAttackAction(entry, { actions, baseFrame }, facing)
    return resolved.ok && canShowHeldArt(resolved.action.steps, this.images, baseFrame) ? resolved.action : null
  }
}
