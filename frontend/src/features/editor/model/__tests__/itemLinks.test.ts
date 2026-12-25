import { describe, expect, it } from 'vitest'
import { emptyLoadout, type Item } from '../equipment'
import type { ActionSet } from '../itemActions'
import { isBroken, itemLosses, type ItemLinks, itemProblem, mirroredContactAreas, moveContactArea } from '../itemLinks'
import type { SpriteAction, SpriteActionStep } from '../spriteActions'

const step = (id: string, spriteId?: number): SpriteActionStep => ({
  id, duration: 100, body: null,
  held: spriteId === undefined ? null : { spriteId, frame: { col: 0, row: 0, spanX: 1, spanY: 1, offsetX: 0, offsetY: 0, duration: 100 }, offsetX: 0, offsetY: 0, order: 'front' },
})
const area = { x: 16, y: 2, width: 10, height: 12 }
const set = (contactAreas: ActionSet['behavior']['contactAreas']): ActionSet => ({ id: 'slash', name: 'Slash', behavior: { type: 'directional_contact', contactTag: 'blade', damage: 1, contactAreas } })
const item = (id: string, actionSetId: string | null = 'slash'): Item => ({ id, name: id, icon: { spriteId: 99, frame: step('x', 1).held!.frame }, actionSetId })
const swing = (sequences: SpriteAction['sequences'], id = 'swing'): SpriteAction => ({ id, name: 'Swing', sequences })
const SWING = swing({ down: { steps: [step('d1'), step('d2')] }, right: { steps: [step('r1'), step('r2')] }, left: { mirrorOf: 'right' } })
const links: ItemLinks = {
  equipment: { items: [item('sword'), item('axe'), item('key', null)], actionSets: [set({ d2: area, r1: area })] },
  loadout: { ...emptyLoadout, actionBindings: [{ actionSetId: 'slash', spriteActionId: 'swing' }] },
}

describe('problems of an item', () => {
  const problem = (actions: SpriteAction[], changes: Partial<ItemLinks> = {}) => itemProblem(item('sword'), { ...links, ...changes }, actions, new Set([7]))

  it('has none, also with a missing menu icon and a direction without steps', () => {
    expect(problem([SWING])).toBeNull()
  })

  it('tells what is not finished yet, which is not broken', () => {
    expect(problem([SWING], { loadout: emptyLoadout })).toBe('missing_binding')
    expect(itemProblem(item('key', null), links, [SWING], new Set())).toBe('missing_action_set')
    expect(['missing_binding', 'missing_action_set', null].map((value) => isBroken(value as never))).toEqual([false, false, false])
  })

  it('does not accept another action with the same name', () => {
    expect(problem([swing(SWING.sequences, 'other')])).toBe('missing_sprite_action')
  })

  it('finds held art of a deleted sprite, but not the art of an existing one', () => {
    const withArt = (spriteId: number) => swing({ down: { steps: [step('d2', spriteId), step('r1')] } })
    expect(problem([withArt(8)])).toBe('missing_held_art')
    expect(problem([withArt(7)])).toBeNull()
  })

  it('finds a contact area without a step', () => {
    expect(problem([swing({ down: { steps: [step('d1'), step('d2')] } })])).toBe('lost_contact_areas')
  })
})

describe('what items lose with a changed sprite', () => {
  const losses = (after: SpriteAction[], changes: Partial<ItemLinks> = {}) => itemLosses({ ...links, ...changes }, [SWING], after)
    .map(({ item: { id }, animation, facings, areas }) => [id, animation, facings, areas])

  it('is nothing after renaming, reordering, adding steps and other art', () => {
    const changed = { ...swing({ ...SWING.sequences, down: { steps: [step('d2', 7), step('new'), step('d1')] }, up: { steps: [step('u1')] } }), name: 'Other' }
    expect(losses([swing({}, 'unrelated'), changed])).toEqual([])
  })

  it('is nothing after deleting a step without an area', () => {
    expect(losses([swing({ ...SWING.sequences, down: { steps: [step('d2')] } })])).toEqual([])
  })

  it('names all items that share a deleted animation, also if another one has its name', () => {
    expect(losses([swing(SWING.sequences, 'copy')])).toEqual([['sword', 'Swing', [], []], ['axe', 'Swing', [], []]])
  })

  it('has the areas of a deleted step on both mirrored sides', () => {
    expect(losses([swing({ ...SWING.sequences, right: { steps: [step('r2')] } })])[0]).toEqual(['sword', null, [], ['left', 'right']])
  })

  it('has the areas of a side that is not mirrored any more', () => {
    expect(losses([swing({ ...SWING.sequences, left: { steps: [step('l1'), step('l2')] } })])[0]).toEqual(['sword', null, [], ['left']])
  })

  it('has directions without steps, also the mirrored one of a deleted side', () => {
    expect(losses([swing({ left: { mirrorOf: 'right' } })])[0]).toEqual(['sword', null, ['down', 'left', 'right'], []])
  })

  it('does not include actions that no item uses', () => {
    expect(losses([], { loadout: emptyLoadout })).toEqual([])
  })
})

describe('repair', () => {
  it('moves an area to another step', () => {
    expect(moveContactArea(set({ gone: area, d1: area }), 'gone', 'd2').behavior.contactAreas).toEqual({ d1: area, d2: area })
  })

  it('mirrors the areas of the opposite side for own steps without areas', () => {
    const unlinked = swing({ ...SWING.sequences, left: { steps: [step('l1'), step('l2')] } })
    const size = { width: 16, height: 16 }
    expect(mirroredContactAreas(set({ r1: area }), unlinked, 'left', size)).toEqual({ l1: { ...area, x: -10 } })
    expect(mirroredContactAreas(set({ r1: area, l2: area }), unlinked, 'left', size)).toBeNull()
    expect(mirroredContactAreas(set({ d1: area }), unlinked, 'left', size)).toBeNull()
    expect(mirroredContactAreas(set({ r1: area }), unlinked, 'down', size)).toBeNull()
    expect(mirroredContactAreas(set({ r1: area }), swing({ ...SWING.sequences, left: { steps: [step('l1')] } }), 'left', size)).toBeNull()
  })
})
