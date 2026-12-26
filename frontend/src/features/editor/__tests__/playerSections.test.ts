// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { Loadout } from '../model/equipment'
import type { PlayerConfig } from '../model/types'
import { stubCanvas } from './harness/canvasStub'
import { HERO_ID } from './harness/fixtures'
import { EQUIPMENT, LOADOUT, openPlayer, PLAYER, type PlayerDialogOptions, SAVE_PLAYER, SAVE_SETUP, SWING, VILLAIN_ID } from './harness/playerDialog'
import { renderEditor } from './harness/renderEditor'
import { makeFrame, makeSprite, makeState, setHero } from './harness/spriteDialog'

const NO_ITEMS = { equipment: { revision: 0, items: [], actionSets: [] }, loadout: { actionBindings: [], ownedItemIds: [], startingSlots: [null, null] } } satisfies PlayerDialogOptions

describe('sections', () => {
  it('opens with the character and can be changed with the arrow keys', async () => {
    const player = await openPlayer()
    expect(player.tabs().map(({ textContent }) => textContent)).toEqual(['Character', 'Items & Actions', 'Starting Equipment'])
    expect(player.section()).toBe('Character')

    await act(async () => { player.tabs()[0].focus() })
    await player.pressKey('ArrowRight')
    expect(player.section()).toBe('Items & Actions')
    expect(document.activeElement).toBe(player.tabs()[1])
    await player.pressKey('ArrowRight')
    expect(player.section()).toBe('Starting Equipment')
    await player.pressKey('ArrowRight')
    expect(player.section()).toBe('Character')
  })

  it('keeps all changes while the section changes, and saves them together', async () => {
    const player = await openPlayer()
    await player.changeWidth('9')
    await player.show('Items & Actions')
    await player.show('Wooden stick')
    await player.choose('Animation of Hero', 'Stab')
    await player.show('Starting Equipment')
    await player.show('Slot L: Empty')
    await player.choose('Item in slot L', 'Wooden stick')
    await player.show('Character')
    expect(player.width().value).toBe('9')
    await player.save()

    const loadout: Loadout = { ...LOADOUT, actionBindings: [...LOADOUT.actionBindings, { actionSetId: 'poke', spriteActionId: 'stab' }], startingSlots: ['sword', 'stick'] }
    expect(player.api.requests(SAVE_SETUP)).toEqual([{ playerConfig: { ...PLAYER, collisionBox: { ...PLAYER.collisionBox, width: 9 }, loadout }, equipment: EQUIPMENT }])
    expect(player.api.requests(SAVE_PLAYER)).toEqual([])
    expect(player.editor.openDialogs()).toEqual([])
  })

  it('discards the changes of all sections with "Cancel", and starts with the character again', async () => {
    const player = await openPlayer()
    await player.show('Starting Equipment')
    await player.choose('Item in slot J', 'Empty')
    await player.editor.clickButton('Cancel')
    await player.editor.wait(500)
    await player.open()

    expect(player.section()).toBe('Character')
    await player.show('Starting Equipment')
    expect(player.valueOf('Item in slot J')).toBe('Iron sword')
    expect(player.api.requests(SAVE_SETUP)).toEqual([])
  })

  it('stays in the section with all changes when saving fails', async () => {
    const player = await openPlayer()
    player.api.when(SAVE_SETUP, { status: 500 })
    await player.show('Starting Equipment')
    await player.choose('Item in slot J', 'Wooden stick')
    await player.save()

    expect(player.editor.openDialogs()).toEqual(['Configure Player'])
    expect(player.section()).toBe('Starting Equipment')
    expect(player.valueOf('Item in slot J')).toBe('Wooden stick')
  })

  it('can save again directly after saving', async () => {
    const player = await openPlayer()
    for (const item of ['Wooden stick', 'Empty']) {
      if (player.editor.openDialogs().length === 0) await player.open()
      await player.show('Starting Equipment')
      await player.choose('Item in slot J', item)
      await player.save()
      expect(player.editor.openDialogs()).toEqual([])
    }
    expect(player.api.data.projects[0]).toMatchObject({ equipment: { revision: 6 }, playerConfig: { loadout: { startingSlots: [null, null] } } })
  })

  it('goes to the invalid field of another section', async () => {
    const player = await openPlayer()
    await player.changeWidth('0')
    await player.show('Starting Equipment')
    expect(player.mark('Character')).toBe('Needs a correction')
    await player.save()

    expect(player.section()).toBe('Character')
    expect(document.activeElement).toBe(player.width())
    expect(player.api.requests(SAVE_PLAYER)).toEqual([])

    await player.changeWidth('10')
    expect(player.mark('Character')).toBeNull()
  })
})

describe('groups of the inspector', () => {
  it('opens the closed group with the invalid field when saving', async () => {
    const player = await openPlayer()
    expect(player.group('Collision box')).toMatchObject({ isOpen: true, mark: null })
    await player.changeWidth('0')
    await player.toggleGroup('Collision box')
    expect(player.group('Collision box')).toEqual({ isOpen: false, text: 'Collision box0 × 6 px', mark: 'Needs a correction' })
    await player.show('Starting Equipment')
    await player.save()

    expect(player.group('Collision box')).toMatchObject({ isOpen: true, mark: null })
    expect(document.activeElement).toBe(player.width())
  })

  it('opens the closed action whose animation has to be chosen again', async () => {
    const player = await openPlayer()
    await player.show('Items & Actions')
    await player.choose('Animation of Hero', 'Stab')
    await player.toggleGroup('Action')
    // The group stays closed for the other items, and in the other sections.
    await player.show('Wooden stick')
    expect(player.group('Action')).toEqual({ isOpen: false, text: 'ActionPoke', mark: 'No animation' })
    await player.show('Character')
    await player.choose('Player sprite', 'Villain')
    await player.save()

    expect(player.group('Action').isOpen).toBe(true)
    expect(document.activeElement?.id).toBe('player-field-animation')
  })

  it('shows only the groups that apply', async () => {
    const player = await openPlayer()
    await player.show('Items & Actions')
    const titles = () => [...player.dialog().querySelectorAll('button[aria-expanded="true"]')].map(({ textContent }) => textContent)
    expect(titles()).toEqual(['Item', 'Action', 'Contact area of step 1'])
    await player.show('Up')
    expect(titles()).toEqual(['Item', 'Action'])
    await player.choose('Action of the item', 'None')
    expect(player.editor.hasButton('Action options')).toBe(false)
  })
})

describe('items and actions', () => {
  it('shows the steps, the box of the movement and the area that hits', async () => {
    const player = await openPlayer()
    await player.show('Items & Actions')
    expect(player.pressed()).toEqual(['Iron sword', 'Down', 'Step 1'])
    expect(player.valueOf('Animation of Hero')).toBe('Swing')
    expect(player.area('Movement box')).toBe('Movement box: 8×6 px at 4, 3')
    expect(player.area('Contact area')).toBeNull()

    await player.show('Step 2')
    expect(player.area('Contact area')).toBe('Contact area: 16×8 px at 0, 16')
    await player.show('Right')
    expect(player.area('Contact area')).toBe('Contact area: 10×12 px at 16, 2')
    await player.show('Left')
    expect(player.area('Contact area')).toBe('Contact area: 10×12 px at -10, 2')
  })

  it('plays the steps with their durations', async () => {
    const player = await openPlayer()
    await player.show('Items & Actions')
    await player.show('Play action')
    expect(player.pressed()).toContain('Step 1')
    await player.editor.wait(110)
    expect(player.pressed()).toContain('Step 2')
    await player.editor.wait(210)
    expect(player.pressed()).toContain('Step 1')
  })

  it('opens the sprite for a direction without steps, and keeps the changes', async () => {
    const player = await openPlayer()
    await player.changeWidth('9')
    await player.show('Items & Actions')
    await player.show('Up')
    expect(player.editor.hasText('This animation has no steps for “Up”. Add them in the sprite.')).toBe(true)
    await player.show('Edit sprite')
    await player.editor.wait(500)
    expect(player.editor.openDialogs()).toHaveLength(2)

    await player.editor.clickButton('Close')
    await player.editor.wait(500)
    expect(player.editor.openDialogs()).toEqual(['Configure Player'])
    await player.show('Character')
    expect(player.width().value).toBe('9')
  })

  it('warns about a stored animation that another sprite does not have, but saves it', async () => {
    const player = await openPlayer()
    await player.choose('Player sprite', 'Villain')
    expect(player.mark('Items & Actions')).toBe('Needs a repair')
    await player.show('Items & Actions')
    expect(player.valueOf('Animation of Villain')).toBe('Missing animation')
    expect(player.editor.hasText('The chosen animation does not exist on Villain. Choose another one.')).toBe(true)
    await player.save()
    expect(player.api.requests<PlayerConfig>(SAVE_PLAYER)).toMatchObject([{ spriteId: VILLAIN_ID }])
  })

  it('does not save a new animation that the chosen sprite does not have', async () => {
    const player = await openPlayer()
    await player.show('Items & Actions')
    await player.show('Wooden stick')
    await player.choose('Animation of Hero', 'Stab')
    await player.show('Character')
    await player.choose('Player sprite', 'Villain')
    expect(player.mark('Items & Actions')).toBe('Needs a correction')
    await player.save()

    expect(player.section()).toBe('Items & Actions')
    expect(player.pressed()).toContain('Wooden stick')
    expect(document.activeElement?.id).toBe('player-field-animation')
    expect(player.api.requests(SAVE_SETUP)).toEqual([])
    await player.choose('Animation of Villain', 'None')
    await player.save()
    expect(player.api.requests<PlayerConfig>(SAVE_PLAYER)).toMatchObject([{ spriteId: VILLAIN_ID }])
  })
})

describe('starting equipment', () => {
  it('previews the item of the selected slot', async () => {
    const player = await openPlayer()
    await player.show('Starting Equipment')
    expect(player.pressed()).toEqual(['Slot J: Iron sword', 'Down', 'Step 1'])
    await player.show('Slot L: Empty')
    expect(player.pressed()).toEqual(['Slot L: Empty', 'Down'])
    expect(player.editor.hasText('This slot is empty. Its button does nothing until an item is assigned.')).toBe(true)
  })

  it('leads to the item whose animation is missing', async () => {
    const player = await openPlayer({ loadout: { ...LOADOUT, startingSlots: ['sword', 'stick'] } })
    await player.show('Starting Equipment')
    expect(player.editor.hasButton('Set up Iron sword')).toBe(false)
    await player.show('Slot L: Wooden stick')
    await player.show('Set up Wooden stick')
    expect(player.section()).toBe('Items & Actions')
    expect(player.pressed()).toContain('Wooden stick')
    expect(player.valueOf('Animation of Hero')).toBe('None')
  })

  it('offers only owned items', async () => {
    const player = await openPlayer()
    await player.show('Starting Equipment')
    await player.toggleOwned('Iron sword')
    expect(player.valueOf('Item in slot J')).toBe('Empty')
    await player.toggleOwned('Wooden stick')
    expect(player.editor.hasText('Choose the owned items first.')).toBe(true)
    await player.save()
    expect(player.api.data.projects[0].playerConfig?.loadout).toEqual({ ...LOADOUT, ownedItemIds: [], startingSlots: [null, null] })
  })

  it('needs no items at all', async () => {
    const player = await openPlayer(NO_ITEMS)
    await player.show('Items & Actions')
    expect(player.editor.hasText('This project has no items. The player can walk, talk and collect things without one.')).toBe(true)
    await player.show('Starting Equipment')
    expect(player.editor.hasText('This project has no items. The player starts with empty hands.')).toBe(true)
    await player.save()
    expect(player.api.requests(SAVE_PLAYER)).toEqual([PLAYER])
  })
})

it('saves the equipment and starts the preview when the dialog was opened with Play', async () => {
  const { api, editor } = await renderEditor({
    data: (data) => {
      Object.assign(data.projects[0], { playerConfig: null, equipment: EQUIPMENT })
      setHero(data, makeSprite(HERO_ID, 'Hero', [makeState('idle', [makeFrame(0, 0)])], { actions: [SWING] }))
    },
  })
  stubCanvas()
  await editor.clickButton('Play')
  await editor.wait(500)
  await editor.clickButton('Starting Equipment')
  const owned = [...document.querySelectorAll('label')].find(({ textContent }) => textContent === 'Iron sword')!
  await act(async () => { owned.querySelector('input')!.click() })

  // Images that never load, because the canvas of the harness is not enough for the engine.
  vi.stubGlobal('Image', class {})
  await editor.clickButton('Save and Play')
  await editor.wait(1000)
  expect(api.requests(SAVE_SETUP)).toMatchObject([{ playerConfig: { spriteId: HERO_ID, loadout: { ownedItemIds: ['sword'] } }, equipment: { revision: 4 } }])
  expect(editor.openDialogs()).toEqual([])
  expect(editor.hasButton('Pause')).toBe(true)
})
