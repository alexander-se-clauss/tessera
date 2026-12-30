// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { openTile } from './harness/tilesetDialog'

const WHOLE = { id: 'whole', name: 'Whole', sprite: { tileIndex: 3, x: 0, y: 0 }, collision: 'solid' }
const CUT = { id: 'cut', name: 'Cut', sprite: { tileIndex: 0, x: 0, y: 0 }, collision: 'passable' }
const STATES = { isStateful: true, stateDefs: [WHOLE, CUT], stateTransitions: [] }
const open = async (states: Record<string, unknown> = STATES) => {
  const app = await openTile({ group: 'Objects', tab: 'Reactions', states, hasImage: false })
  return { ...app, saved: () => app.savedSettings('objects', 4)?.contactReactions }
}

describe('reactions of an object to items', () => {
  it('has none at first', async () => {
    const { dialog } = await open({})
    expect(dialog.reactions()).toEqual([])
    expect(dialog.hasText('Items have no effect on this object. Add a contact tag to change that.')).toBe(true)
  })

  it('saves a different reaction for each tag', async () => {
    const { dialog, saved } = await open()
    await dialog.toggleOption('Destructible')
    await dialog.addReaction()
    await dialog.typeTag(1, 'blade')
    await dialog.typeHitPoints('3')
    await dialog.chooseIn('When destroyed', 'Cut')
    expect(dialog.hasText('Passable')).toBe(true)
    await dialog.addReaction()
    await dialog.typeTag(2, 'fire')
    await dialog.chooseReaction(2, 'Switch state')
    await dialog.addReaction()
    await dialog.chooseReaction(3, 'Ignore')
    expect(dialog.reactions()).toEqual(['blade Take damage', 'fire Switch state Cut', 'tag 1 Ignore'])
    expect(saved()).toEqual({
      destructible: true, hitPoints: 3, defeatStateId: 'cut',
      responses: [{ contactTag: 'blade', type: 'damage' }, { contactTag: 'fire', type: 'switch_state', stateId: 'cut' }, { contactTag: 'tag 1', type: 'ignore' }],
    })
    await dialog.click('Delete reaction', 0)
    expect(dialog.reactions()).toEqual(['fire Switch state Cut', 'tag 1 Ignore'])
  })

  it('shows saved reactions, and does not save invalid input', async () => {
    const responses = [{ contactTag: 'blade', type: 'damage' }, { contactTag: 'fire', type: 'ignore' }]
    const { api, dialog } = await open({ contactReactions: { hitPoints: 2, defeatStateId: null, responses } })
    expect(dialog.reactions()).toEqual(['blade Take damage', 'fire Ignore'])
    for (const points of ['0', '', '1000', '1.5']) await dialog.typeHitPoints(points)
    expect(dialog.hasText('Enter 1 to 999.')).toBe(true)
    await dialog.typeTag(1, 'fire')
    expect(dialog.hasText('This tag already has a reaction.')).toBe(true)
    await dialog.typeTag(1, ' ')
    expect(dialog.hasText('Enter a contact tag.')).toBe(true)
    expect(api.calls).toEqual([])
  })

  it('TESS-511: a tile without states can be destroyed by several tags and leaves nothing', async () => {
    const { dialog, saved } = await open({})
    await dialog.toggleOption('Destructible')
    expect(dialog.hasText('Nothing destroys this object yet. Add a contact tag that damages or destroys it.')).toBe(true)
    for (const [index, tag] of ['blade', 'fire', 'song'].entries()) {
      await dialog.addReaction()
      await dialog.typeTag(index + 1, tag)
      if (tag !== 'blade') await dialog.chooseReaction(index + 1, 'Destroy')
    }
    expect(dialog.reactions()).toEqual(['blade Take damage', 'fire Destroy', 'song Destroy'])
    expect(saved()).toEqual({
      destructible: true, hitPoints: 1, defeatStateId: null,
      responses: [{ contactTag: 'blade', type: 'damage' }, { contactTag: 'fire', type: 'destroy' }, { contactTag: 'song', type: 'destroy' }],
    })
  })

  it('TESS-511: an older tile with damage is destructible, and turning that off keeps its settings', async () => {
    const older = { hitPoints: 2, defeatStateId: 'cut', responses: [{ contactTag: 'blade', type: 'damage' }] }
    const { api, dialog, saved } = await open({ ...STATES, contactReactions: older })
    expect(dialog.isChecked('Destructible')).toBe(true)
    expect(api.calls).toEqual([])
    await dialog.toggleOption('Destructible')
    expect(saved()).toEqual({ ...older, destructible: false })
    expect(dialog.hasText('Damage and destruction have no effect while "Destructible" is off.')).toBe(true)
    await dialog.toggleOption('Destructible')
    expect(saved()).toEqual({ ...older, destructible: true })
  })

  it('TESS-511: a tile stays destructible without its last damage', async () => {
    const { dialog, saved } = await open({ contactReactions: { hitPoints: 2, defeatStateId: null, responses: [{ contactTag: 'blade', type: 'damage' }] } })
    await dialog.click('Delete reaction', 0)
    expect(saved()).toEqual({ destructible: true, hitPoints: 2, defeatStateId: null, responses: [] })
  })

  it('TESS-526: a destructible tile resets on leaving the map by default, and keeps another choice', async () => {
    const older = { hitPoints: 2, defeatStateId: 'cut', responses: [{ contactTag: 'blade', type: 'damage' }] }
    const { api, dialog, saved } = await open({ ...STATES, contactReactions: older })
    expect(dialog.hasText('Reset')).toBe(true)
    expect(document.body.textContent).toContain('On leaving the map')
    expect(api.calls).toEqual([])
    await dialog.chooseIn('Reset behavior', 'Never (destroyed only once)')
    const changed = { ...older, destructible: true, resetBehavior: 'never' }
    expect(saved()).toEqual(changed)
    await dialog.typeHitPoints('3')
    await dialog.toggleOption('Destructible')
    expect(dialog.hasText('Reset')).toBe(false)
    await dialog.toggleOption('Destructible')
    expect(saved()).toEqual({ ...changed, hitPoints: 3 })
    await dialog.close()
    await dialog.openImport('Outdoor')
    await dialog.selectGroup('Objects')
    await dialog.selectTile([0, 0])
    await dialog.openTab('Reactions')
    expect(document.body.textContent).toContain('Never (destroyed only once)')
  })

  it('no longer refers to a state that is deleted', async () => {
    const responses = [{ contactTag: 'fire', type: 'switch_state', stateId: 'cut' }]
    const { dialog, saved } = await open({ ...STATES, contactReactions: { hitPoints: 2, defeatStateId: 'cut', responses } })
    await dialog.openTab('States')
    await dialog.click('Delete state')
    expect(saved()).toEqual({ hitPoints: 2, defeatStateId: null, responses: [{ contactTag: 'fire', type: 'ignore' }] })
    await dialog.openTab('Reactions')
    expect(dialog.reactions()).toEqual(['fire Ignore'])
  })

  it('explains why a chosen state has no effect while states are off', async () => {
    const responses = [{ contactTag: 'fire', type: 'switch_state', stateId: 'cut' }]
    const { dialog } = await open({ ...STATES, isStateful: false, contactReactions: { hitPoints: 1, defeatStateId: null, responses } })
    expect(dialog.reactions()).toEqual(['fire Switch state State is off'])
    expect(dialog.hasText('The chosen states have no effect while "Stateful object" is off in the States tab.')).toBe(true)
  })
})
