/**
 * What a destroyed object or a defeated enemy can leave, as whole percentages. The rest up to 100 is the chance for nothing.
 * The reward of a chest or another collectible is something else (`lootType`).
 */
export type DropChances = { heart: number; rupee1: number; rupee5: number; rupee10: number }
export type DropKind = keyof DropChances

/** A single pickup. The amount of rupees is in it, so it is never several ones. */
export type Drop = { type: 'heart' } | { type: 'rupee'; amount: 1 | 5 | 10 }

export const NO_DROPS: DropChances = { heart: 0, rupee1: 0, rupee5: 0, rupee10: 0 }

/** In the order of the roll and of the fields. */
export const DROP_KINDS: DropKind[] = ['heart', 'rupee1', 'rupee5', 'rupee10']

export const DROP_NAMES: Record<DropKind, string> = { heart: 'Heart', rupee1: '1 rupee', rupee5: '5 rupees', rupee10: '10 rupees' }

const DROPS: Record<DropKind, Drop> = {
  heart: { type: 'heart' },
  rupee1: { type: 'rupee', amount: 1 },
  rupee5: { type: 'rupee', amount: 5 },
  rupee10: { type: 'rupee', amount: 10 },
}

const totalChance = (chances: DropChances) => DROP_KINDS.reduce((sum, kind) => sum + chances[kind], 0)

/** The chance for nothing. Negative if the chances are not valid. */
export const nothingChance = (chances: DropChances) => 100 - totalChance(chances)

export const hasDrops = (chances: DropChances) => totalChance(chances) > 0

/** Such as "Heart 25%, 5 rupees 3%, nothing 72%". */
export function dropSummary(chances: DropChances): string {
  if (!hasDrops(chances)) return 'No drops'
  const parts = DROP_KINDS.filter((kind) => chances[kind] > 0).map((kind) => `${DROP_NAMES[kind]} ${chances[kind]}%`)
  return [...parts, ...(nothingChance(chances) > 0 ? [`nothing ${nothingChance(chances)}%`] : [])].join(', ')
}

/** Why the chances cannot be saved, or null. `DropValidation` in the backend has the same rules. */
export function dropProblem(chances: DropChances): string | null {
  const kinds = Object.keys(chances)
  if (kinds.length !== DROP_KINDS.length || !DROP_KINDS.every((kind) => kinds.includes(kind))) return 'Enter a chance for a heart, 1, 5 and 10 rupees.'
  if (!DROP_KINDS.every((kind) => Number.isInteger(chances[kind]) && chances[kind] >= 0 && chances[kind] <= 100)) return 'Enter whole percentages from 0 to 100.'
  return totalChance(chances) > 100 ? 'The chances add up to more than 100%.' : null
}

/** The chances of a placement: its own ones, which replace all of the defaults, or else the current defaults of its tile or type. */
export function effectiveDrops(defaults: DropChances | null | undefined, own: DropChances | null | undefined): DropChances {
  return own ?? defaults ?? NO_DROPS
}

/** Rolls once. `random` returns a number from 0 to below 1, like `Math.random`. */
export function rollDrop(chances: DropChances, random: () => number): Drop | null {
  const roll = random() * 100
  let end = 0
  for (const kind of DROP_KINDS) {
    end += chances[kind]
    if (roll < end) return DROPS[kind]
  }
  return null
}
