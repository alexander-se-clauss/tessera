import { describe, expect, it } from 'vitest'
import { emptyEquipment, emptyLoadout } from '../../../model/equipment'
import {
  addActionSet, addItem, changeActionSet, changeBehavior, changeItem, duplicateActionSet, removeActionSet, removeItem,
} from '../itemDraft'
import { defaultPlayerForm } from '../playerConfigForm'
import { bindAction, type PlayerDraft, setOwned, setSlot } from '../playerDraft'

const empty: PlayerDraft = { form: defaultPlayerForm(1), equipment: emptyEquipment, loadout: emptyLoadout }

/** One item with an action that has an animation and an area. */
function withSword() {
  const { draft, itemId } = addItem(empty)
  const withAction = addActionSet(draft, itemId)
  const setId = withAction.equipment.actionSets[0].id
  const bound = { ...withAction, loadout: bindAction(withAction.loadout, setId, 'swing') }
  return { draft: changeActionSet(bound, setId, (set) => changeBehavior(set, { contactAreas: { r1: { x: 16, y: 0, width: 8, height: 8 } } })), itemId, setId }
}

describe('items', () => {
  it('starts without an icon, an action and an owner', () => {
    const { draft, itemId } = addItem(empty)
    expect(draft.equipment.items).toEqual([{ id: itemId, name: 'Item 1', icon: null, actionSetId: null }])
    expect(draft.loadout).toEqual(emptyLoadout)
    expect(itemId).toMatch(/^item-[0-9a-f]{8}$/)
  })

  it('keeps the ID when the name changes', () => {
    const { draft, itemId } = addItem(empty)
    expect(changeItem(draft, itemId, { name: 'Iron sword' }).equipment.items).toEqual([{ id: itemId, name: 'Iron sword', icon: null, actionSetId: null }])
  })

  it('leaves the slot and the owned items when it is deleted, but its action stays', () => {
    const { draft, itemId } = withSword()
    const equipped = { ...draft, loadout: setSlot(setOwned(draft.loadout, itemId, true), 0, itemId) }
    const next = removeItem(equipped, itemId)
    expect(next.equipment.items).toEqual([])
    expect(next.loadout).toMatchObject({ ownedItemIds: [], startingSlots: [null, null] })
    expect(next.equipment.actionSets).toHaveLength(1)
  })
})

describe('actions', () => {
  it('starts without an animation and areas', () => {
    const { draft, itemId } = addItem(empty)
    const next = addActionSet(draft, itemId)
    const [set] = next.equipment.actionSets
    expect(set).toMatchObject({ name: 'Action 1', behavior: { type: 'directional_contact', contactAreas: {} } })
    expect(next.equipment.items[0].actionSetId).toBe(set.id)
    expect(next.loadout.actionBindings).toEqual([])
  })

  it('changes a copy without the original', () => {
    const { draft, itemId, setId } = withSword()
    const copied = duplicateActionSet(draft, itemId)
    const copyId = copied.equipment.items[0].actionSetId!
    expect(copyId).not.toBe(setId)
    expect(copied.loadout.actionBindings).toEqual([{ actionSetId: setId, spriteActionId: 'swing' }, { actionSetId: copyId, spriteActionId: 'swing' }])

    const changed = changeActionSet(copied, copyId, (set) => changeBehavior(set, { damage: 5, contactTag: 'blunt', contactAreas: {} }))
    const [original, copy] = changed.equipment.actionSets
    expect(original).toEqual(draft.equipment.actionSets[0])
    expect(copy).toMatchObject({ name: 'Action 1 copy', behavior: { damage: 5, contactTag: 'blunt', contactAreas: {} } })
  })

  it('is removed from all items with its animation', () => {
    const { draft, setId } = withSword()
    const second = addItem(draft)
    const shared = changeItem(second.draft, second.itemId, { actionSetId: setId })
    const next = removeActionSet(shared, setId)
    expect(next.equipment.items.map(({ actionSetId }) => actionSetId)).toEqual([null, null])
    expect([next.equipment.actionSets, next.loadout.actionBindings]).toEqual([[], []])
  })
})
