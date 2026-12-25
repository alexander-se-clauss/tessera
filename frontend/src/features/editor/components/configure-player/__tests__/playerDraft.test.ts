import { describe, expect, it } from 'vitest'
import { emptyEquipment, emptyLoadout, type Equipment, type Loadout } from '../../../model/equipment'
import type { SpriteAction } from '../../../model/spriteActions'
import { defaultPlayerForm } from '../playerConfigForm'
import { bindAction, draftProblems, draftToSetup, fieldId, itemProblem, type PlayerDraft, setOwned, setSlot, storedPlayer } from '../playerDraft'

const swing: SpriteAction = { id: 'swing', name: 'Swing', sequences: {} }
const equipment: Equipment = {
  revision: 3,
  items: [
    { id: 'sword', name: 'Sword', icon: null, actionSetId: 'slash' },
    { id: 'stick', name: 'Stick', icon: null, actionSetId: 'slash' },
    { id: 'key', name: 'Key', icon: null, actionSetId: null },
  ],
  actionSets: [{ id: 'slash', name: 'Slash', behavior: { type: 'directional_contact', contactTag: 'blade', damage: 1, contactAreas: {} } }],
}
const loadout: Loadout = { actionBindings: [{ actionSetId: 'slash', spriteActionId: 'swing' }], ownedItemIds: ['sword', 'stick'], startingSlots: ['sword', 'stick'] }
const stored = { equipment, loadout }
const draft = (changes: Partial<PlayerDraft> = {}): PlayerDraft => ({ form: defaultPlayerForm(1), equipment, loadout, ...changes })

describe('slots and owned items', () => {
  it('swaps an item that is in the other slot', () => {
    expect(setSlot(loadout, 0, 'stick').startingSlots).toEqual(['stick', 'sword'])
    expect(setSlot(loadout, 1, 'sword').startingSlots).toEqual(['stick', 'sword'])
  })

  it('empties one slot and leaves the other one', () => {
    expect(setSlot(loadout, 0, null).startingSlots).toEqual([null, 'stick'])
    expect(setSlot(setSlot(loadout, 0, null), 1, null).startingSlots).toEqual([null, null])
  })

  it('takes an item out of its slot when it is not owned any more', () => {
    expect(setOwned(loadout, 'stick', false)).toEqual({ ...loadout, ownedItemIds: ['sword'], startingSlots: ['sword', null] })
  })

  it('owns an item once and does not equip it', () => {
    expect(setOwned(setOwned(emptyLoadout, 'sword', true), 'sword', true)).toEqual({ ...emptyLoadout, ownedItemIds: ['sword'] })
  })
})

it('has one animation for each action set', () => {
  expect(bindAction(loadout, 'slash', 'stab').actionBindings).toEqual([{ actionSetId: 'slash', spriteActionId: 'stab' }])
  expect(bindAction(loadout, 'slash', null).actionBindings).toEqual([])
})

it('tells what an item is missing', () => {
  const [sword, , key] = equipment.items
  expect(itemProblem(sword, draft(), [swing])).toBeNull()
  expect(itemProblem(sword, draft(), [])).toBe('missing_sprite_action')
  expect(itemProblem(sword, draft({ loadout: emptyLoadout }), [swing])).toBe('missing_binding')
  expect(itemProblem(key, draft(), [swing])).toBe('missing_action_set')
})

describe('problems before saving', () => {
  it('has none for a player without items', () => {
    expect(draftProblems(draft({ equipment: emptyEquipment, loadout: emptyLoadout }), storedPlayer(null, undefined), { actions: [] })).toEqual([])
  })

  it('allows a stored animation that the sprite does not have, but not a new one', () => {
    expect(draftProblems(draft(), stored, { actions: [] })).toEqual([])
    const changed = draft({ loadout: bindAction(loadout, 'slash', 'stab') })
    expect(draftProblems(changed, stored, { actions: [swing] })).toEqual([
      { section: 'items', fieldId: fieldId('animation'), itemId: 'sword' },
      { section: 'items', fieldId: fieldId('animation'), itemId: 'stick' },
    ])
  })

  it('starts with the character', () => {
    const changed = draft({ form: { ...defaultPlayerForm(1), collisionOffsetX: '-1' }, loadout: bindAction(loadout, 'slash', 'stab') })
    expect(draftProblems(changed, stored, { actions: [] }).map(({ section }) => section)).toEqual(['character', 'items', 'items'])
    expect(draftProblems(changed, stored, null).map((problem) => problem.fieldId)).toEqual([fieldId('spriteId'), fieldId('collisionOffsetX')])
  })
})

it('sends the equipment only if something of it changed', () => {
  const sprite = { id: 1, actions: [swing] }
  expect(draftToSetup(draft(), sprite, stored)).toEqual({ playerConfig: expect.not.objectContaining({ loadout }), equipment: null })
  const changed = setSlot(loadout, 0, null)
  expect(draftToSetup(draft({ loadout: changed }), sprite, stored)).toMatchObject({ playerConfig: { spriteId: 1, loadout: changed }, equipment })
})

it('leaves out a new broken link of an action that no item uses', () => {
  const unused = draft({ equipment: { ...equipment, items: [] }, loadout: { ...emptyLoadout, actionBindings: [{ actionSetId: 'slash', spriteActionId: 'stab' }] } })
  expect(draftProblems(unused, stored, { actions: [swing] })).toEqual([])
  expect(draftToSetup(unused, { id: 1, actions: [swing] }, stored).playerConfig.loadout?.actionBindings).toEqual([])
})
