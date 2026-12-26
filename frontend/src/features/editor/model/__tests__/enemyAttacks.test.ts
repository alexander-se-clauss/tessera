import { describe, expect, it } from 'vitest'
import { attackLosses, attackProblem, canHit, resolveAttackAction, sequenceFrames } from '../enemyAttacks'
import type { SpriteAction } from '../spriteActions'
import type { AttackAction, EnemyAttack, EnemyType } from '../types'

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

it('finds held art of a deleted sprite only if the sprites are known', () => {
  const held = { spriteId: 8, frame: { col: 0, row: 0, spanX: 1, spanY: 1, offsetX: 0, offsetY: 0, duration: 100 }, offsetX: 0, offsetY: 0, order: 'front' as const }
  const withArt: SpriteAction = { ...BITE, sequences: { right: { steps: [step('r1'), { ...step('r2'), held }] } } }
  expect(attackProblem(attack(action()), [withArt])).toBeNull()
  expect(attackProblem(attack(action()), [withArt], new Set([8]))).toBeNull()
  expect(attackProblem(attack(action()), [withArt], new Set([7]))).toBe('missing_held_art')
})

it('can hit only with an area of an existing step', () => {
  const area = { x: 0, y: 0, width: 1, height: 1 }
  expect(canHit(attack(action({ contactAreas: {} }), action()), [BITE])).toBe(true)
  expect(canHit(attack(action({ contactAreas: {} })), [BITE])).toBe(false)
  expect(canHit(attack(action({ contactAreas: { gone: area } })), [BITE])).toBe(false)
  expect(canHit(attack(action()), [])).toBe(false)
})

it('lists what a sequence shows, and nothing for a direction in which it does not start', () => {
  const sequence = attack(action(), { type: 'pause', duration: 300 }, action())
  const shown = (facing: 'left' | 'up') => sequenceFrames(sequence, ENEMY, facing)?.map((frame) => [frame.entryIndex, frame.step?.id ?? null, frame.duration])
  expect(shown('left')).toEqual([[0, 'r1', 100], [0, 'r2', 100], [1, null, 300], [2, 'r1', 100], [2, 'r2', 100]])
  expect(shown('up')).toBeUndefined()
})

describe('what attacks lose with a changed sprite', () => {
  const area = { x: 0, y: 0, width: 1, height: 1 }
  const CLAW: SpriteAction = { ...BITE, id: 'claw', name: 'Claw' }
  const enemy = (name: string, attacks: EnemyAttack[] | null) => ({ name, config: { attacks } }) as EnemyType
  const losses = (attacks: EnemyAttack[] | null, after: SpriteAction[]) => attackLosses([enemy('Slime', attacks)], [BITE, CLAW], after)
    .map(({ enemy: { name }, attack: { name: attackName }, animation, facings, areas }) => [name, attackName, animation, facings, areas])

  it('names each deleted animation once', () => {
    expect(losses([attack(action(), action(), action({ spriteActionId: 'claw', contactAreas: {} }))], [])).toEqual([['Slime', 'Bite', 'Bite', [], []], ['Slime', 'Bite', 'Claw', [], []]])
  })

  it('finds the area of a later strike with the same animation', () => {
    const twice = attack(action({ contactAreas: { r1: area } }), action({ contactAreas: { r2: area } }))
    const after = { ...BITE, sequences: { ...BITE.sequences, right: { steps: [step('r1')] } } }
    expect(losses([twice], [after])).toEqual([['Slime', 'Bite', null, [], ['left', 'right']]])
  })

  it('is nothing for unused animations, a new name and enemies without attacks', () => {
    expect(losses([attack(action())], [{ ...BITE, name: 'Snap' }])).toEqual([])
    expect(losses(null, [])).toEqual([])
  })
})
