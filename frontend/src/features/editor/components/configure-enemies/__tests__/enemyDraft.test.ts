import { describe, expect, it } from 'vitest'
import { NO_DROPS } from '../../../model/drops'
import type { SpriteAction } from '../../../model/spriteActions'
import type { EnemyType } from '../../../model/types'
import { duplicateEnemy, type EnemyForm, enemyToDraft, firstProblem, formToRequest, hasUnsavedChanges, MAX_NAME_LENGTH, newEnemy } from '../enemyDraft'

const SLIME: EnemyType = {
  id: '7', projectId: 1, spriteId: 30, name: 'Slime', createdAt: '', updatedAt: '',
  config: { moveSpeed: 1.5, collisionBox: { width: 8, height: 6, offsetX: 4, offsetY: 9 }, movement: { type: 'patrol', axis: 'vertical', distance: 5 }, touchDamage: 2, hitPoints: 4, immuneTags: ['fire'], senses: { range: 3, giveUpRange: 7, needsClearView: false, reaction: 'turn', followSpeed: 4 },
    attacks: [{ id: 'a', name: 'Bite', range: 1.5, cooldown: 800, sequence: [{ type: 'pause', duration: 200 }, { type: 'action', spriteActionId: 'bite', damage: 2, contactAreas: { s1: { x: 16, y: 0, width: 8, height: 8 } } }] }] },
}
const change = (changes: Partial<EnemyForm>) => {
  const draft = enemyToDraft(SLIME)
  return { ...draft, form: { ...draft.form, ...changes } }
}

it('saves a loaded enemy type unchanged', () => {
  expect(formToRequest(enemyToDraft(SLIME).form)).toEqual({ name: 'Slime', spriteId: 30, config: { ...SLIME.config, sounds: {}, drops: NO_DROPS } })
})

it('TESS-513: keeps the stored drops', () => {
  const drops = { heart: 25, rupee1: 6, rupee5: 3, rupee10: 1 }
  const draft = enemyToDraft({ ...SLIME, config: { ...SLIME.config, drops } })
  expect(formToRequest(draft.form).config.drops).toEqual(drops)
  expect(formToRequest(duplicateEnemy(draft, []).form).config.drops).toEqual(drops)
})

it('shows the defaults for settings that were never stored', () => {
  const draft = enemyToDraft({ ...SLIME, config: { moveSpeed: null, collisionBox: null, movement: null, touchDamage: null, hitPoints: null, immuneTags: null, senses: null, attacks: null } })
  expect(formToRequest(draft.form).config).toEqual({ moveSpeed: 2, collisionBox: { width: 12, height: 10, offsetX: 2, offsetY: 6 }, movement: { type: 'stand' }, touchDamage: 0, hitPoints: 1, immuneTags: [], senses: null, attacks: [], sounds: {}, drops: NO_DROPS })
  expect(hasUnsavedChanges(draft)).toBe(false)
})

it('saves only the values of the chosen movement, and keeps the others in the form', () => {
  const movementOf = (changes: Partial<EnemyForm>) => formToRequest(change(changes).form).config.movement
  expect(movementOf({ movement: 'stand' })).toEqual({ type: 'stand' })
  expect(movementOf({ movement: 'wander' })).toEqual({ type: 'wander', radius: 3 })
  expect(movementOf({ movement: 'patrol' })).toEqual({ type: 'patrol', axis: 'vertical', distance: 5 })
})

it('saves the senses only while they are on', () => {
  expect(formToRequest(change({ noticesPlayer: false }).form).config.senses).toBeNull()
  const standing = enemyToDraft({ ...SLIME, config: { ...SLIME.config, senses: null } })
  expect(formToRequest({ ...standing.form, noticesPlayer: true }).config.senses).toEqual({ range: 4, giveUpRange: 6, needsClearView: true, reaction: 'follow', followSpeed: 2.5 })
})

describe('unsaved changes', () => {
  it('knows a change and that it was taken back', () => {
    expect(hasUnsavedChanges(change({ moveSpeed: '3' }))).toBe(true)
    expect(hasUnsavedChanges(change({ moveSpeed: '1.5' }))).toBe(false)
    expect(hasUnsavedChanges(change({ immuneTags: ['fire', 'ice'] }))).toBe(true)
    expect(hasUnsavedChanges(change({ immuneTags: ['fire'] }))).toBe(false)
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

describe('the field to correct before saving', () => {
  const BITE: SpriteAction = { id: 'bite', name: 'Bite', sequences: { right: { steps: [{ id: 's1', duration: 100, body: null, held: null }] } } }
  const CLAW: SpriteAction = { ...BITE, id: 'claw', sequences: {} }
  const sprites = new Map([[30, [BITE, CLAW]], [31, []]])

  it.each([
    ['nothing', {}, null],
    ['a missing sprite', { spriteId: 99 }, { section: 'character', fieldId: 'enemy-field-spriteId' }],
    ['no sprite', { spriteId: '' as const }, { section: 'character', fieldId: 'enemy-field-spriteId' }],
    ['an empty height', { collisionHeight: '' }, { section: 'character', fieldId: 'enemy-field-collisionHeight', group: 'collision' }],
    ['a stored attack whose link broke with another sprite', { spriteId: 31 }, null],
  ])('is found: %s', (_name, changes, expected) => {
    expect(firstProblem(change(changes), sprites)).toEqual(expected)
  })

  it('is the animation of an attack that a copy cannot store', () => {
    const copy = duplicateEnemy(change({ spriteId: 31 }), [])
    expect(firstProblem(copy, sprites)).toEqual({ section: 'attacks', group: 'entry', fieldId: 'enemy-field-attackAnimation', link: { attackId: 'a', entryIndex: 1, missing: 'action' } })
  })

  it('is a contact area that does not fit to a newly chosen animation', () => {
    const [attack] = enemyToDraft(SLIME).form.attacks
    const sequence = attack.sequence.map((entry) => (entry.type === 'action' ? { ...entry, spriteActionId: 'claw' } : entry))
    expect(firstProblem(change({ attacks: [{ ...attack, sequence }] }), sprites)).toMatchObject({ section: 'attacks', group: 'contact', fieldId: 'enemy-field-contactAreas', link: { missing: 'steps' } })
  })
})
