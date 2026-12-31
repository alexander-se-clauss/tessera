// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import type { Tileset } from '../model/types'
import { makeFrame, makeSprite, makeState } from './harness/spriteDialog'
import { openTile, reopen } from './harness/tilesetDialog'

const WHOLE = { id: 'whole', name: 'Whole', sprite: { tileIndex: 3, x: 0, y: 0 }, collision: 'solid' }
const CUT = { id: 'cut', name: 'Cut', sprite: { tileIndex: 0, x: 0, y: 0 }, collision: 'passable' }
const STATES = { isStateful: true, stateDefs: [WHOLE, CUT], stateTransitions: [] }
const open = async (states: Record<string, unknown> = STATES, sprites: Tileset[] = []) => {
  const app = await openTile({ group: 'Objects', tab: 'Reactions', states, hasImage: false, sprites })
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
    const { api, dialog } = await open({ contactReactions: { destructible: true, hitPoints: 2, defeatStateId: null, responses } })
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

  it('TESS-511: turning a destructible tile off keeps its settings', async () => {
    const reactions = { destructible: true, hitPoints: 2, defeatStateId: 'cut', responses: [{ contactTag: 'blade', type: 'damage' }] }
    const { api, dialog, saved } = await open({ ...STATES, contactReactions: reactions })
    expect(dialog.isChecked('Destructible')).toBe(true)
    expect(api.calls).toEqual([])
    await dialog.toggleOption('Destructible')
    expect(saved()).toEqual({ ...reactions, destructible: false })
    expect(dialog.hasText('Damage and destruction have no effect while "Destructible" is off.')).toBe(true)
    await dialog.toggleOption('Destructible')
    expect(saved()).toEqual(reactions)
  })

  it('TESS-511: a tile stays destructible without its last damage', async () => {
    const { dialog, saved } = await open({ contactReactions: { destructible: true, hitPoints: 2, defeatStateId: null, responses: [{ contactTag: 'blade', type: 'damage' }] } })
    await dialog.click('Delete reaction', 0)
    expect(saved()).toEqual({ destructible: true, hitPoints: 2, defeatStateId: null, responses: [] })
  })

  it('TESS-526: a destructible tile resets on leaving the map by default, and keeps another choice', async () => {
    const reactions = { destructible: true, hitPoints: 2, defeatStateId: 'cut', responses: [{ contactTag: 'blade', type: 'damage' }] }
    const { api, dialog, saved } = await open({ ...STATES, contactReactions: reactions })
    expect(dialog.hasText('Reset')).toBe(true)
    expect(document.body.textContent).toContain('On leaving the map')
    expect(api.calls).toEqual([])
    await dialog.chooseIn('Reset behavior', 'Never (destroyed only once)')
    const changed = { ...reactions, resetBehavior: 'never' }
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
    const { dialog, saved } = await open({ ...STATES, contactReactions: { destructible: true, hitPoints: 2, defeatStateId: 'cut', responses } })
    await dialog.openTab('States')
    await dialog.click('Delete state')
    expect(saved()).toEqual({ destructible: true, hitPoints: 2, defeatStateId: null, responses: [{ contactTag: 'fire', type: 'ignore' }] })
    await dialog.openTab('Reactions')
    expect(dialog.reactions()).toEqual(['fire Ignore'])
  })

  it('explains why a chosen state has no effect while states are off', async () => {
    const responses = [{ contactTag: 'fire', type: 'switch_state', stateId: 'cut' }]
    const { dialog } = await open({ ...STATES, isStateful: false, contactReactions: { destructible: false, hitPoints: 1, defeatStateId: null, responses } })
    expect(dialog.reactions()).toEqual(['fire Switch state State is off'])
    expect(dialog.hasText('The chosen states have no effect while "Stateful object" is off in the States tab.')).toBe(true)
  })
})

describe('TESS-524: destruction effect', () => {
  const PUFF = makeSprite(81, 'Puff', [
    makeState('empty', []), makeState('puff_right', [makeFrame(0, 0, { duration: 1000 }), makeFrame(16, 0, { duration: 1000 })]), { ...makeState('puff_left', []), mirrorOf: 'state-puff_right' }, { ...makeState('lost', []), mirrorOf: 'gone' },
  ], { category: 'effect' })
  const LEAVES = makeSprite(82, 'Leaves', [makeState('fall', [makeFrame(32, 0)])], { category: 'effect' })
  const older = { destructible: true, hitPoints: 2, defeatStateId: null, responses: [{ contactTag: 'blade', type: 'damage' }] }
  const effect = { spriteId: 81, stateId: 'state-puff_left', offsetX: 3, offsetY: -8 }

  it('is chosen, moved, replaced and removed, and keeps the other settings', async () => {
    const { api, dialog, saved } = await open({ contactReactions: older }, [PUFF, LEAVES])
    expect(dialog.effectPreview()).toBeNull()
    expect(api.calls).toEqual([])
    await dialog.chooseIn('Effect', 'Puff')
    expect(saved()).toEqual({ ...older, destructionEffect: { ...effect, stateId: 'state-puff_right', offsetX: 0, offsetY: 0 } })
    await dialog.chooseIn('Effect state', 'puff_left')
    await dialog.typeEffectOffset('X', '3')
    await dialog.typeEffectOffset('Y', '-8')
    expect(saved()).toEqual({ ...older, destructionEffect: effect })
    for (const offset of ['513', '1.5', '']) await dialog.typeEffectOffset('X', offset)
    expect(saved()).toEqual({ ...older, destructionEffect: effect })
    await dialog.chooseIn('Effect', 'Leaves')
    expect(saved()).toEqual({ ...older, destructionEffect: { ...effect, spriteId: 82, stateId: 'state-fall' } })
    await dialog.chooseIn('Effect', 'None')
    expect(saved()).toEqual(older)
    expect(JSON.stringify(saved())).not.toContain('destructionEffect')
  })

  it('is still there after the dialog was closed', async () => {
    const { dialog, ...app } = await open({}, [PUFF])
    await dialog.toggleOption('Destructible')
    await dialog.chooseIn('Effect', 'Puff')
    await dialog.typeEffectOffset('Y', '-4')
    await reopen({ ...app, dialog })
    await dialog.selectGroup('Objects')
    await dialog.selectTile([0, 0])
    await dialog.openTab('Reactions')
    expect(document.querySelector<HTMLInputElement>('[aria-label="Effect offset Y"]')!.value).toBe('-4')
    expect(dialog.hasText('puff_right')).toBe(true)
  })

  it('offers only states that can be shown', async () => {
    const { dialog } = await open({ contactReactions: { ...older, destructionEffect: effect } }, [PUFF])
    await expect(dialog.chooseIn('Effect state', 'empty')).rejects.toThrow('option "empty"')
    await expect(dialog.chooseIn('Effect state', 'lost')).rejects.toThrow('option "lost"')
  })

  it('plays once in the preview and then shows its first frame again', async () => {
    const { dialog, editor } = await open({ contactReactions: { ...older, destructionEffect: effect } }, [PUFF])
    const first = `${PUFF.imageUrl} 0,0 16x16`
    const image = (section: string) => dialog.effectPreview()!.includes(section)
    await editor.wait(100)
    expect(dialog.effectPreview()).not.toBe('')
    const still = dialog.effectPreview()
    await editor.wait(3000)
    expect(dialog.effectPreview()).toBe(still)
    await dialog.click('Play effect')
    // The click has already used a part of the first second.
    await editor.wait(1000)
    expect([dialog.effectPreview() === still, image(first)]).toEqual([false, false])
    await editor.wait(850)
    expect(dialog.effectPreview()).toBe('')
    await editor.wait(3000)
    expect(dialog.effectPreview()).toBe(still)
  })

  it.each([
    ['a deleted sprite', { ...effect, spriteId: 99 }, 'This sprite no longer exists.'],
    ['a state without frames', { ...effect, stateId: 'state-empty' }, 'This state has no frames.'],
    ['a deleted state', { ...effect, stateId: 'gone' }, 'This state has no frames.'],
  ])('explains %s and can be replaced', async (_name, broken, hint) => {
    const { api, dialog, saved } = await open({ contactReactions: { ...older, destructionEffect: broken } }, [PUFF])
    expect(dialog.hasText(hint)).toBe(true)
    expect(dialog.effectPreview()).toBeNull()
    expect(api.calls).toEqual([])
    await (broken.spriteId === 99 ? dialog.chooseIn('Effect', 'Puff') : dialog.chooseIn('Effect state', 'puff_right'))
    expect(saved()).toEqual({ ...older, destructionEffect: { ...effect, stateId: 'state-puff_right' } })
    expect(dialog.hasText(hint)).toBe(false)
  })
})
