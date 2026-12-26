import { describe, expect, it } from 'vitest'
import type { EnemyType } from '../../../model/types'
import { duplicateEnemy, type EnemyForm, enemyToDraft, firstProblem, formToRequest, hasUnsavedChanges, MAX_NAME_LENGTH, newEnemy } from '../enemyDraft'

const SLIME: EnemyType = {
  id: '7', projectId: 1, spriteId: 30, name: 'Slime', createdAt: '', updatedAt: '',
  config: { moveSpeed: 1.5, collisionBox: { width: 8, height: 6, offsetX: 4, offsetY: 9 } },
}
const change = (changes: Partial<EnemyForm>) => {
  const draft = enemyToDraft(SLIME)
  return { ...draft, form: { ...draft.form, ...changes } }
}

it('saves a loaded enemy type unchanged', () => {
  expect(formToRequest(enemyToDraft(SLIME).form)).toEqual({ name: 'Slime', spriteId: 30, config: SLIME.config })
})

it('shows the defaults for settings that were never stored', () => {
  const draft = enemyToDraft({ ...SLIME, config: { moveSpeed: null, collisionBox: null } })
  expect(formToRequest(draft.form).config).toEqual({ moveSpeed: 2, collisionBox: { width: 12, height: 10, offsetX: 2, offsetY: 6 } })
  expect(hasUnsavedChanges(draft)).toBe(false)
})

describe('unsaved changes', () => {
  it('knows a change and that it was taken back', () => {
    expect(hasUnsavedChanges(change({ moveSpeed: '3' }))).toBe(true)
    expect(hasUnsavedChanges(change({ moveSpeed: '1.5' }))).toBe(false)
  })

  it('counts an enemy that was never stored', () => {
    expect(hasUnsavedChanges(newEnemy([], 30))).toBe(true)
    expect(hasUnsavedChanges(duplicateEnemy(enemyToDraft(SLIME), [SLIME]))).toBe(true)
  })
})

describe('new enemies', () => {
  it('get a free name', () => {
    expect(newEnemy([{ name: 'Enemy 1' }], 30).form).toMatchObject({ name: 'Enemy 2', spriteId: 30 })
  })

  it('copy the settings that are shown, under a new name', () => {
    const copy = duplicateEnemy(change({ moveSpeed: '4' }), [SLIME, { name: 'Slime copy 1' }])
    expect(copy).toMatchObject({ id: null, stored: null, form: { ...change({ moveSpeed: '4' }).form, name: 'Slime copy 2' } })
  })

  it('keep the name of a copy within the limit', () => {
    expect(duplicateEnemy(change({ name: 'x'.repeat(MAX_NAME_LENGTH) }), []).form.name.length).toBeLessThanOrEqual(MAX_NAME_LENGTH)
  })
})

it.each([
  ['nothing', {}, null],
  ['a missing sprite', { spriteId: 99 }, { fieldId: 'enemy-field-spriteId' }],
  ['no sprite', { spriteId: '' as const }, { fieldId: 'enemy-field-spriteId' }],
  ['an empty height', { collisionHeight: '' }, { fieldId: 'enemy-field-collisionHeight', group: 'collision' }],
])('finds the field to correct: %s', (_name, changes, expected) => {
  expect(firstProblem(change(changes).form, new Set([30]))).toEqual(expected)
})
