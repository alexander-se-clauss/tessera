/** In seconds, for projects without an own value. */
export const DEFAULT_INVINCIBLE_DURATION = 0.8

/** An enemy moves the player this far away, in tiles and seconds. */
export const SHIFT = { distance: 0.5, duration: 0.1 }

const BLINKS = 2
/** In seconds. A long invincible time must not hide the player for long. */
const MAX_BLINK_DURATION = 0.15

/** Whether the player is just not drawn. The blinking is spread over the whole time, however long it is. */
export function isBlinkedOut(left: number, duration: number): boolean {
  if (left <= 0) return false
  const period = duration / BLINKS
  const elapsed = duration - left
  const start = Math.min(BLINKS - 1, Math.floor(elapsed / period)) * period
  return elapsed - start < Math.min(MAX_BLINK_DURATION, period / 2)
}
