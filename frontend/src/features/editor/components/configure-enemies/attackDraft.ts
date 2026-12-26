import { deletedContactSteps } from '../../model/equipment'
import { nextName } from '../../model/nextName'
import type { SpriteAction } from '../../model/spriteActions'
import type { AttackAction, AttackPause, EnemyAttack } from '../../model/types'
import { MAX_HALF_HEARTS } from '../../preview/engine/PlayerState'

/** The same limits as `EnemyAttackValidation` in the backend. Times are in milliseconds. */
export const attackLimits = {
  attacks: 20,
  entries: 50,
  name: 120,
  range: { min: 0.1, max: 20 },
  cooldown: { min: 0, max: 60_000 },
  pause: { min: 1, max: 10_000 },
  damage: { min: 0, max: MAX_HALF_HEARTS },
}

export type AttackEntry = EnemyAttack['sequence'][number]

export const newAction = ({ id }: SpriteAction): AttackAction => ({ type: 'action', spriteActionId: id, damage: 1, contactAreas: {} })
export const newPause = (): AttackPause => ({ type: 'pause', duration: 300 })

/** An attack needs an action, so it starts with this one. The range is within the reach of a new contact area. */
export function newAttack(attacks: EnemyAttack[], action: SpriteAction): EnemyAttack {
  return { id: crypto.randomUUID(), name: nextName('Attack', attacks), range: 0.5, cooldown: 1000, sequence: [newAction(action)] }
}

export function changeAttack(attacks: EnemyAttack[], attackId: string, changes: Partial<Omit<EnemyAttack, 'id'>>): EnemyAttack[] {
  return attacks.map((attack) => (attack.id === attackId ? { ...attack, ...changes } : attack))
}

/** The same list if there is no place in this direction. */
export function moveInList<T>(list: T[], index: number, offset: -1 | 1): T[] {
  const target = index + offset
  if (!(index in list) || !(target in list)) return list
  const next = [...list]
  next.splice(target, 0, ...next.splice(index, 1))
  return next
}

// ── Sequence ───────────────────────────────────────────────────────────────

/** Adds the entry behind another one. */
export const insertEntry = (sequence: AttackEntry[], index: number, entry: AttackEntry): AttackEntry[] => sequence.toSpliced(index + 1, 0, entry)

export const changeEntry = (sequence: AttackEntry[], index: number, entry: AttackEntry): AttackEntry[] => sequence.map((current, position) => (position === index ? entry : current))

/** The last action has to stay. */
export function canRemoveEntry(sequence: AttackEntry[], index: number): boolean {
  return sequence.some(({ type }, position) => type === 'action' && position !== index)
}

export function removeEntry(sequence: AttackEntry[], index: number): AttackEntry[] {
  return canRemoveEntry(sequence, index) ? sequence.toSpliced(index, 1) : sequence
}

// ── Broken links before saving ─────────────────────────────────────────────

export type NewBrokenLink = { attackId: string; entryIndex: number; missing: 'action' | 'steps' }

/** The first link that the server refuses. One that the same attack already had stays allowed, so that it does not block other changes. */
export function newBrokenLink(attacks: EnemyAttack[], stored: EnemyAttack[], actions: SpriteAction[]): NewBrokenLink | null {
  for (const { id, sequence } of attacks) {
    const known = (stored.find((attack) => attack.id === id)?.sequence ?? []).filter((entry) => entry.type === 'action')
    for (const [entryIndex, entry] of sequence.entries()) {
      if (entry.type !== 'action') continue
      const same = known.filter(({ spriteActionId }) => spriteActionId === entry.spriteActionId)
      const action = actions.find((candidate) => candidate.id === entry.spriteActionId)
      if (!action && same.length === 0) return { attackId: id, entryIndex, missing: 'action' }
      const lostSteps = action ? deletedContactSteps({ behavior: entry }, action) : Object.keys(entry.contactAreas)
      if (lostSteps.some((stepId) => !same.some(({ contactAreas }) => Object.hasOwn(contactAreas, stepId)))) return { attackId: id, entryIndex, missing: 'steps' }
    }
  }
  return null
}
