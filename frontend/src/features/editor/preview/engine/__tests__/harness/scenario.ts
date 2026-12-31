import type { Direction } from '../../PlayerEntity'
import type { GameEvent, ObservedObject } from '../../observation'
import { buildEngine, type EngineOptions } from './buildEngine'

/** At the default speed of 4 tiles per second, the player moves exactly 1 px in this time, without rounding errors. */
const FRAME = 1 / 64
const FRAMES_PER_TILE = 16
const KEYS: Record<Direction, string> = { up: 'w', left: 'a', down: 's', right: 'd' }

/**
 * Plays a game with the keyboard and controlled time, and sees only what `GameEngine.observe` and `onEvent` report.
 * See "Observing a game" in `docs/architecture/preview-engine.md`.
 */
export function startScenario(options: Omit<EngineOptions, 'api'> = {}) {
  const events: GameEvent[] = []
  const { engine, press, release } = buildEngine({ ...options, api: { onEvent: (event) => events.push(event) } })

  const wait = (seconds: number) => {
    for (let frame = 0; frame < Math.round(seconds / FRAME); frame += 1) engine.step(FRAME)
  }
  /** Lets the answers of all requests arrive. The mocked ones need no time. */
  const answer = async () => { for (let count = 0; count < 50; count += 1) await Promise.resolve() }

  const hold = (direction: Direction, frames: number) => {
    press(KEYS[direction])
    wait(frames * FRAME)
    release(KEYS[direction])
  }

  return {
    observe: () => engine.observe(),
    /** Everything that happened so far. */
    events: () => structuredClone(events),
    /** The object as it is now. The current map is the default. */
    object: (id: string, mapId = engine.observe().mapId): ObservedObject | undefined => engine.observe().objectsByMap[mapId].find((object) => object.id === id),
    wait,
    answer,
    /** Holds the key as long as the player needs for the way. Something solid stops the player earlier. */
    walk: (direction: Direction, tiles = 1) => hold(direction, tiles * FRAMES_PER_TILE),
    /** Presses the key for one frame. Next to something solid, the player only turns. */
    tap: (direction: Direction) => hold(direction, 1),
    /** The action key. */
    act: () => {
      press('k')
      release('k')
      wait(FRAME)
    },
    /** Walks over the border at which the player stands, and waits until the next map is entered. */
    async cross(direction: Direction) {
      hold(direction, 1)
      await answer()
      wait(1)
    },
  }
}
