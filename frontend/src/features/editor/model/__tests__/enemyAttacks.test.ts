import { expect, it } from 'vitest'
import { attackProblem, resolveAttackAction } from '../enemyAttacks'
import type { SpriteAction } from '../spriteActions'
import type { AttackAction, EnemyAttack } from '../types'

const step = (id: string) => ({ id, duration: 100, body: null, held: null })
const BITE: SpriteAction = { id: 'bite', name: 'Bite', sequences: { right: { steps: [step('r1'), step('r2')] }, left: { mirrorOf: 'right' } } }
const action = (changes: Partial<AttackAction> = {}): AttackAction => ({ type: 'action', spriteActionId: 'bite', damage: 3, contactAreas: { r2: { x: 14, y: 2, width: 10, height: 6 } }, ...changes })
const attack = (...sequence: EnemyAttack['sequence']): EnemyAttack => ({ id: 'a', name: 'Bite', range: 1, cooldown: 0, sequence })
const ENEMY = { baseFrame: { width: 16, height: 16 }, actions: [BITE] }

it('resolves an action like an item, with the areas of a mirrored side reflected', () => {
  const areas = (facing: 'left' | 'right') => {
    const result = resolveAttackAction(action(), ENEMY, facing)
    return result.ok && result.action.steps.map(({ contactArea }) => contactArea)
  }
  expect(areas('right')).toEqual([null, { x: 14, y: 2, width: 10, height: 6 }])
  expect(areas('left')).toEqual([null, { x: -8, y: 2, width: 10, height: 6 }])
  expect(resolveAttackAction(action(), ENEMY, 'right')).toMatchObject({ action: { facing: 'right', behavior: { damage: 3 } } })
  expect(resolveAttackAction(action(), ENEMY, 'up')).toEqual({ ok: false, problem: 'missing_sequence' })
  expect(resolveAttackAction(action({ spriteActionId: 'gone' }), ENEMY, 'right')).toEqual({ ok: false, problem: 'missing_sprite_action' })
})

it('finds a broken link anywhere in the sequence', () => {
  const pause = { type: 'pause' as const, duration: 100 }
  expect(attackProblem(attack(action(), pause, action()), [BITE])).toBeNull()
  expect(attackProblem(attack(action(), pause, action({ spriteActionId: 'gone' })), [BITE])).toBe('missing_sprite_action')
  expect(attackProblem(attack(action({ contactAreas: { gone: { x: 0, y: 0, width: 1, height: 1 } } })), [BITE])).toBe('lost_contact_areas')
})
