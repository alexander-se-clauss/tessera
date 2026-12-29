// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { Equipment } from '../model/equipment'
import { getSpriteFrameSourceRect } from '../model/sprite'
import type { PlayerConfig } from '../model/types'
import { switchWithLabel } from './harness/elements'
import { HERO_ID } from './harness/fixtures'
import { EQUIPMENT, openPlayer, SAVE_PLAYER, SAVE_SETUP } from './harness/playerDialog'
import { createSpriteDialogDriver } from './harness/spriteDialog'

type Setup = { playerConfig: PlayerConfig; equipment: Equipment }

const NO_ITEMS = { equipment: { revision: 0, items: [], actionSets: [] }, loadout: { actionBindings: [], ownedItemIds: [], startingSlots: [null, null] as [null, null] } }

async function openItems(options?: Parameters<typeof openPlayer>[0]) {
  const player = await openPlayer(options)
  await player.show('Items & Actions')
  return { ...player, saved: () => player.api.requests<Setup>(SAVE_SETUP).at(-1)! }
}

it('builds two items from nothing, with a shared and then a copied action', async () => {
  const player = await openItems(NO_ITEMS)
  await player.show('New item')
  await player.enter('Item name', 'Sword')
  await player.show('New action')
  await player.enter('Action name', 'Slash')
  await player.enter('Contact tag', ' blade ')
  await player.enter('Damage', '2')
  await player.choose('Animation of Hero', 'Swing')
  await player.show('Step 2')
  await player.show('Add contact area')

  await player.show('New item')
  await player.enter('Item name', 'Axe')
  await player.choose('Action of the item', 'Slash')
  expect(player.editor.hasText('Shared with Sword. Changes apply to all of them.')).toBe(true)
  await player.openOptions('Action options')
  await player.chooseOption('Use a copy')
  expect(player.editor.hasText('Shared with Sword. Changes apply to all of them.')).toBe(false)
  await player.enter('Damage', '5')

  await player.show('Starting Equipment')
  await player.toggleOwned('Sword')
  await player.toggleOwned('Axe')
  await player.choose('Item in slot J', 'Sword')
  await player.show('Slot L: Empty')
  await player.choose('Item in slot L', 'Axe')
  await player.save()

  const { equipment: { items, actionSets }, playerConfig: { loadout } } = player.saved()
  const area = { d2: { x: 0, y: 16, width: 16, height: 16 } }
  expect(actionSets.map(({ name, behavior }) => [name, behavior])).toEqual([
    ['Slash', { type: 'directional_contact', contactTag: 'blade', damage: 2, contactAreas: area }],
    ['Slash copy', { type: 'directional_contact', contactTag: 'blade', damage: 5, contactAreas: area }],
  ])
  expect(items.map(({ name, actionSetId }) => [name, actionSetId])).toEqual([['Sword', actionSets[0].id], ['Axe', actionSets[1].id]])
  expect(loadout).toEqual({
    actionBindings: actionSets.map(({ id }) => ({ actionSetId: id, spriteActionId: 'swing' })),
    ownedItemIds: items.map(({ id }) => id), startingSlots: items.map(({ id }) => id),
  })

  // The next opening shows what was stored.
  await player.open()
  await player.show('Items & Actions')
  await player.show('Axe')
  expect(player.field('Damage').value).toBe('5')
  await player.openOptions('Item options')
  expect(player.options()[0]).toContain(items[1].id)
})

it('TESS-441: an item without an action can grant swimming', async () => {
  const player = await openItems(NO_ITEMS)
  await player.show('New item')
  const checkbox = () => switchWithLabel(document.querySelector('[role="dialog"]')!, 'Grants swimming')
  expect(checkbox().checked).toBe(false)
  await act(async () => { checkbox().click() })
  await player.save()
  expect(player.saved().equipment.items).toEqual([{ id: expect.any(String), name: 'Item 1', icon: null, actionSetId: null, grantsSwimming: true }])

  await player.open()
  await player.show('Items & Actions')
  await player.show('Item 1')
  expect(checkbox().checked).toBe(true)
})

describe('contact areas', () => {
  it('can be changed with the keyboard and with numbers', async () => {
    const player = await openItems()
    await player.show('Right')
    const press = (key: string, shiftKey = false) => act(async () => {
      player.areaElement('Contact area')!.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }))
    })
    await press('ArrowRight')
    await press('ArrowUp')
    await press('ArrowLeft', true)
    await press('ArrowDown', true)
    expect(player.area('Contact area')).toBe('Contact area: 9×13 px at 17, 1')
    await player.enter('X (px)', '-3')
    expect(player.area('Contact area')).toBe('Contact area: 9×13 px at -3, 1')
    await player.save()
    expect(player.saved().equipment.actionSets[0].behavior.contactAreas).toEqual({ ...EQUIPMENT.actionSets[0].behavior.contactAreas, r1: { x: -3, y: 1, width: 9, height: 13 } })
  })

  it('can be dragged and resized with the mouse', async () => {
    const player = await openItems()
    await player.show('Right')
    const mouse = (target: Element | Window, type: string, clientX: number, clientY: number) => act(async () => {
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY }))
    })
    const element = player.areaElement('Contact area')!
    const zoom = Number.parseFloat(element.style.width) / 10
    const drag = async (target: Element, x: number, y: number) => {
      await mouse(target, 'mousedown', 50, 50)
      await mouse(window, 'mousemove', 50 + x * zoom, 50 + y * zoom)
      await mouse(window, 'mouseup', 50 + x * zoom, 50 + y * zoom)
    }
    await drag(element, 4, -2)
    expect(player.area('Contact area')).toBe('Contact area: 10×12 px at 20, 0')
    await drag(element.querySelector('[data-testid="resize-area"]')!, 2, -20)
    expect(player.area('Contact area')).toBe('Contact area: 12×1 px at 20, 0')
  })

  it('is edited on the side that has the steps', async () => {
    const player = await openItems()
    await player.show('Left')
    expect(player.areaElement('Contact area')!.tabIndex).toBe(-1)
    await player.show('Edit right')
    await player.show('Remove area')
    expect(player.area('Contact area')).toBeNull()
    await player.show('Left')
    expect(player.area('Contact area')).toBeNull()
  })

  it('cannot be changed in the starting equipment', async () => {
    const player = await openItems()
    await player.show('Starting Equipment')
    await player.show('Right')
    expect(player.areaElement('Contact area')!.getAttribute('role')).toBe('img')
    expect(player.editor.hasButton('Remove area')).toBe(false)
  })
})

describe('invalid input', () => {
  it.each([['Item name', '  ', 'Iron sword'], ['Contact tag', '', 'slash'], ['Damage', '1000', '1'], ['Damage', '', '1']])('does not take over "%s" with "%s"', async (label, value, saved) => {
    const player = await openItems()
    await player.enter(label, value)
    expect(player.field(label).getAttribute('aria-invalid')).toBe('true')
    await act(async () => { player.field(label).focus(); player.field(label).blur() })
    expect(player.field(label).value).toBe(saved)
    await player.save()
    expect(player.api.requests(SAVE_SETUP)).toEqual([])
    expect(player.api.requests(SAVE_PLAYER)).toHaveLength(1)
  })
})

describe('removing', () => {
  it('deletes an item with its slot, and saves the rest', async () => {
    const player = await openItems()
    await player.openOptions('Item options')
    await player.chooseOption('Delete item')
    await player.chooseOption('Also delete from the starting equipment?')
    expect(player.pressed()).toContain('Wooden stick')
    await player.save()
    expect(player.saved().equipment.items.map(({ id }) => id)).toEqual(['stick'])
    expect(player.saved().playerConfig.loadout).toMatchObject({ ownedItemIds: ['stick'], startingSlots: [null, null] })
  })

  it('asks before a shared action is deleted', async () => {
    const player = await openItems()
    await player.show('Wooden stick')
    await player.choose('Action of the item', 'Slash')
    await player.openOptions('Action options')
    await player.chooseOption('Delete action')
    await player.chooseOption('Delete for 2 items?')
    await player.save()
    expect(player.saved().equipment.items.map(({ actionSetId }) => actionSetId)).toEqual([null, null])
    expect(player.saved().equipment.actionSets.map(({ id }) => id)).toEqual(['poke'])
  })
})

it('picks the menu icon from a sheet', async () => {
  const player = await openItems()
  await player.show('Wooden stick')
  await player.show('Choose menu icon')
  await player.editor.wait(500)
  const sheet = createSpriteDialogDriver(player.editor)
  await sheet.clickSheet([16, 0])
  await player.editor.clickButton('Use icon')
  await player.editor.wait(500)
  await player.save()
  const icon = player.saved().equipment.items[1].icon!
  expect(icon.spriteId).toBe(HERO_ID)
  expect(getSpriteFrameSourceRect(icon.frame, 16, 16)).toEqual({ x: 16, y: 0, width: 16, height: 16 })
})

it('keeps the new item when saving fails', async () => {
  const player = await openItems()
  player.api.when(SAVE_SETUP, { status: 409, body: { message: 'The equipment was changed elsewhere in the meantime.' } })
  await player.show('New item')
  await player.enter('Item name', 'Lamp')
  await player.save()
  expect(player.editor.openDialogs()).toEqual(['Configure Player'])
  expect(player.pressed()).toContain('Lamp')
  expect(player.field('Item name').value).toBe('Lamp')
})

it('copies the item ID', async () => {
  const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
  const player = await openItems()
  await player.openOptions('Item options')
  await player.chooseOption('Copy ID')
  expect(writeText).toHaveBeenCalledWith('sword')
  expect(player.options()[0]).toMatch(/^Copiedsword /)
})

it('TESS-420: previews the adjusted crop and inherited transparency through save and reopen', async () => {
  const player = await openItems({ blockedColors: ['#0000ff'] })
  const sheet = createSpriteDialogDriver(player.editor)
  const pick = async () => {
    await player.show('Wooden stick')
    await player.show('Choose menu icon')
    await player.editor.wait(500)
  }
  const preview = () => document.querySelector<HTMLCanvasElement>('[data-testid="icon-preview"] canvas')!
  await pick()
  await sheet.clickSheet([18, 19])
  expect(sheet.selection()).toBe('16,16 16x16')
  await sheet.changeSetting('Offset X', '3')
  await sheet.changeSetting('Offset Y', '-2')
  expect(sheet.selection()).toBe('19,14 16x16')
  expect(player.editor.hasText('#0000ff')).toBe(true)
  expect(player.canvas.drawnOn(preview())[0].source).toEqual([19, 14, 16, 16])
  const pixels = player.canvas.transparentOn(preview())
  expect(pixels).toContain('0,0')
  expect(pixels).not.toContain('15,15')
  const result = preview().toDataURL()
  await player.editor.clickButton('Use icon')
  await player.editor.wait(500)
  expect(document.querySelector<HTMLCanvasElement>('[aria-label="Choose menu icon"] canvas')!.toDataURL()).toBe(result)
  await player.save()
  await player.open()
  await player.show('Items & Actions')
  await pick()
  expect(sheet.selection()).toBe('19,14 16x16')
  expect(preview().toDataURL()).toBe(result)
  await sheet.clickSheet([20, 15])
  expect(sheet.selection()).toBeNull()
  expect(preview()).toBeNull()
  await player.editor.clickButton('Cancel')
  await player.editor.wait(500)
  await pick()
  expect(sheet.selection()).toBe('19,14 16x16')
})

it('TESS-420: limits both axes at sheet edges and resets selection and colors on sheet change', async () => {
  const player = await openItems({ blockedColors: ['#123456'] })
  await player.show('Choose menu icon')
  await player.editor.wait(500)
  const sheet = createSpriteDialogDriver(player.editor)
  await sheet.clickSheet([0, 48])
  await sheet.stepSetting('Offset X', 'Down')
  await sheet.stepSetting('Offset Y', 'Up')
  expect(sheet.selection()).toBe('0,48 16x16')
  await sheet.clickSheet([48, 0])
  await sheet.stepSetting('Offset X', 'Up')
  await sheet.stepSetting('Offset Y', 'Down')
  expect(sheet.selection()).toBe('48,0 16x16')
  const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1)!
  await act(async () => { dialog.querySelector('[role="combobox"]')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })) })
  await act(async () => { [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((option) => option.textContent === 'Villain')!.click() })
  await player.editor.wait(500)
  expect(sheet.selection()).toBeNull()
  expect(dialog.querySelector('[data-testid="icon-preview"] canvas')).toBeNull()
  expect(dialog.textContent).not.toContain('#123456')
  expect(dialog.textContent).toContain('None')
  await sheet.clickSheet([16, 16])
  expect(sheet.setting('Offset X')).toBe('0')
  expect(sheet.setting('Offset Y')).toBe('0')
})

it('TESS-484: an item has its own sounds', async () => {
  const player = await openItems()
  await player.show('Item soundsProject defaults')
  await player.choose('Player receives it', 'Off')
  await player.save()
  expect(player.saved().equipment.items.map(({ sounds }) => sounds ?? null)).toContainEqual({ treasure: 'off' })
})

it('TESS-483: an action has its own sounds', async () => {
  const player = await openItems()
  await player.show('Action soundsProject defaults')
  await player.choose('Player attacks', 'Off')
  await player.save()
  expect(player.saved().equipment.actionSets.map(({ sounds }) => sounds ?? null)).toContainEqual({ swing: 'off' })
})
