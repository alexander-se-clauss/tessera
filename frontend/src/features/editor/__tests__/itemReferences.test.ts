// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import type { Equipment } from '../model/equipment'
import type { SpriteAction } from '../model/spriteActions'
import type { PlayerConfig } from '../model/types'
import type { TilesetRequest } from '../tilesets'
import { HERO_ID } from './harness/fixtures'
import { EQUIPMENT, openPlayer, SAVE_SETUP, STAB, SWING, VILLAIN_ID } from './harness/playerDialog'
import { createSpriteDialogDriver, makeFrame } from './harness/spriteDialog'

const SAVE_SPRITE = `PUT /api/tilesets/${HERO_ID}`
const REPAIR = 'Configure player… (items need a repair)'
type Setup = { playerConfig: PlayerConfig; equipment: Equipment }

/** Opens a sprite, with the action "Swing". The item "Iron sword" uses the one of the player sprite. */
async function editSprite(options?: Parameters<typeof openPlayer>[0], name = 'Hero') {
  const player = await openPlayer(options)
  const { editor, api } = player
  await editor.clickButton('Cancel')
  await editor.wait(500)
  const sprite = createSpriteDialogDriver(editor)
  await sprite.openEdit(name)
  await editor.clickText('Swing')
  return {
    ...player,
    sprite,
    saveSprite: async () => {
      await editor.clickButton('Save')
      await editor.wait(1000)
    },
    savedActions: () => (api.requests<TilesetRequest>(SAVE_SPRITE).at(-1)?.metadata as { actions?: SpriteAction[] } | undefined)?.actions,
    openRepair: async () => {
      await editor.openMenu('Player', REPAIR)
      await editor.wait(500)
      await player.show('Items & Actions')
    },
  }
}

describe('saving a sprite whose steps have contact areas', () => {
  it('names the item, and saves nothing while the user keeps editing', async () => {
    const app = await editSprite()
    await app.editor.clickButton('Step 2')
    await app.editor.clickButton('Delete step')
    await app.saveSprite()
    expect(app.editor.openDialogs()).toContain('Items use what you changed')
    expect(app.editor.hasText('Iron sword: Contact areas are lost for down.')).toBe(true)

    await app.editor.clickButton('Keep editing')
    await app.editor.wait(500)
    expect(app.savedActions()).toBeUndefined()
    expect(app.editor.openDialogs()).not.toContain('Items use what you changed')
  })

  it('can be saved anyway, and the area gets a new step in the player dialog', async () => {
    const app = await editSprite()
    await app.editor.clickButton('Step 2')
    await app.editor.clickButton('Delete step')
    await app.saveSprite()
    await app.editor.clickButton('Save anyway')
    await app.editor.wait(1000)
    expect(app.savedActions()?.[0].sequences.down).toMatchObject({ steps: [{ id: 'd1' }] })

    await app.openRepair()
    expect(app.mark('Items & Actions')).toBe('Needs a repair')
    await app.show('Use 16×8 px at 0, 16 for step 1')
    expect(app.area('Contact area')).toBe('Contact area: 16×8 px at 0, 16')
    expect(app.mark('Items & Actions')).toBeNull()
    await app.save()
    const { equipment } = app.api.requests<Setup>(SAVE_SETUP).at(-1)!
    expect(equipment.actionSets[0].behavior.contactAreas).toEqual({ d1: { x: 0, y: 16, width: 16, height: 8 }, r1: { x: 16, y: 2, width: 10, height: 12 } })

    await app.open()
    await app.show('Items & Actions')
    expect(app.area('Contact area')).toBe('Contact area: 16×8 px at 0, 16')
  })

  it('does not ask after a new name and a new step', async () => {
    const app = await editSprite()
    await app.editor.typeInto('Action name', 'Slash')
    await app.editor.clickButton('Add step')
    await app.saveSprite()
    expect(app.editor.openDialogs()).toEqual([])
    expect(app.savedActions()?.[0]).toMatchObject({ id: 'swing', name: 'Slash' })
  })

  it('does not ask for another sprite, although its action has the same ID', async () => {
    const app = await editSprite({ villainActions: [SWING] }, 'Villain')
    await app.editor.clickButton('Step 2')
    await app.editor.clickButton('Delete step')
    await app.saveSprite()
    expect(app.editor.openDialogs()).toEqual([])
    expect(app.api.requests<TilesetRequest>(`PUT /api/tilesets/${VILLAIN_ID}`)).toHaveLength(1)
  })
})

it('copies the contact areas for a side that is not mirrored any more', async () => {
  const unlinked: SpriteAction = { ...SWING, sequences: { ...SWING.sequences, left: { steps: [{ id: 'l1', duration: 100, body: null, parts: [] }] } } }
  const player = await openPlayer({ heroActions: [unlinked] })
  await player.show('Items & Actions')
  await player.show('Left')
  expect(player.area('Contact area')).toBeNull()
  await player.show('Copy the contact areas of right, mirrored')
  expect(player.area('Contact area')).toBe('Contact area: 10×12 px at -10, 2')
  expect(player.editor.hasButton('Copy the contact areas of right, mirrored')).toBe(false)
})

it('never uses another animation with the same name, and says which item is affected', async () => {
  const player = await openPlayer({ heroActions: [{ ...SWING, id: 'new-swing' }, STAB] })
  await player.show('Items & Actions')
  expect(player.valueOf('Animation of Hero')).toBe('Missing animation')
  await player.choose('Animation of Hero', 'Swing')
  await player.save()
  expect(player.api.requests<Setup>(SAVE_SETUP)[0].playerConfig.loadout?.actionBindings).toEqual([{ actionSetId: 'slash', spriteActionId: 'new-swing' }])
})

it('removes areas of an old animation only after a click', async () => {
  const player = await openPlayer()
  await player.show('Items & Actions')
  await player.choose('Animation of Hero', 'Stab')
  expect(player.editor.hasText('2 contact areas have no step in this animation and hit nothing. Select a step without a contact area to use them there, or remove them.')).toBe(true)
  await player.choose('Animation of Hero', 'Swing')
  await player.show('Step 2')
  expect(player.area('Contact area')).toBe('Contact area: 16×8 px at 0, 16')

  await player.choose('Animation of Hero', 'Stab')
  await player.show('Remove all')
  await player.save()
  expect(player.api.requests<Setup>(SAVE_SETUP)[0].equipment.actionSets[0].behavior.contactAreas).toEqual({})
})

it('does not offer to replace the area that a step already has', async () => {
  const behavior = { ...EQUIPMENT.actionSets[0].behavior }
  behavior.contactAreas = { ...behavior.contactAreas, gone: { x: 1, y: 2, width: 3, height: 4 } }
  const player = await openPlayer({ equipment: { ...EQUIPMENT, actionSets: [{ ...EQUIPMENT.actionSets[0], behavior }, ...EQUIPMENT.actionSets.slice(1)] } })
  await player.show('Items & Actions')
  await player.show('Down')
  await player.show('Step 2')
  expect(player.editor.hasButton('Remove 3×4 px at 1, 2')).toBe(true)
  expect(player.editor.hasButton('Use 3×4 px at 1, 2 for step 2')).toBe(false)
  await player.show('Step 1')
  expect(player.editor.hasButton('Use 3×4 px at 1, 2 for step 1')).toBe(true)
})

it('tells missing held art apart from a missing menu icon', async () => {
  const part = { spriteId: 99, frame: makeFrame(0, 0), offsetX: 0, offsetY: 0, order: 'front' as const }
  const player = await openPlayer({ heroActions: [{ ...SWING, sequences: { down: { steps: [{ id: 'd2', duration: 100, body: null, parts: [part] }] }, right: SWING.sequences.right } }] })
  await player.show('Items & Actions')
  expect(player.editor.hasText('The held art of this animation is missing. The item does nothing until the art is replaced in the sprite.')).toBe(true)
  expect(player.editor.hasButton('Edit sprite')).toBe(true)
  expect(player.mark('Items & Actions')).toBe('Needs a repair')
})

it('a missing menu icon is only a note', async () => {
  const player = await openPlayer({ icon: { spriteId: 99, frame: makeFrame(0, 0) } })
  await player.show('Items & Actions')
  expect(player.editor.hasText('The sprite of the icon was deleted. The item still works.')).toBe(true)
  expect(player.mark('Items & Actions')).toBeNull()
})

it('asks before an item of the starting equipment is deleted', async () => {
  const player = await openPlayer()
  await player.show('Items & Actions')
  await player.openOptions('Item options')
  await player.chooseOption('Delete item')
  expect(player.pressed()).toContain('Iron sword')
  await player.chooseOption('Also delete from the starting equipment?')
  expect(player.pressed()).not.toContain('Iron sword')
})

it('does not overwrite items that were changed elsewhere, and keeps the draft open', async () => {
  const player = await openPlayer()
  await player.show('Items & Actions')
  await player.enter('Item name', 'Old tab')
  const project = player.api.data.projects[0]
  const elsewhere = { ...project.equipment, revision: project.equipment.revision + 1, items: [] }
  project.equipment = elsewhere
  await player.save()
  expect(player.editor.openDialogs()).toEqual(['Configure Player'])
  expect(player.editor.hasText('Could not save the player configuration. The equipment was changed elsewhere in the meantime.')).toBe(true)
  expect(player.field('Item name').value).toBe('Old tab')
  expect(player.api.data.projects[0].equipment).toEqual(elsewhere)
})
