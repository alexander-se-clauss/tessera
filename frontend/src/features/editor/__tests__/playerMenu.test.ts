// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import type { HudSettings } from '../model/hudSettings'
import { getSpriteFrameSourceRect } from '../model/sprite'
import { HUD_REGIONS } from '../preview/engine/hud'
import { heroIcon, openPlayerMenu, RESET_HUD, SAVE_HUD } from './harness/playerMenuDialog'

const BUILT_IN = ['Full heart: Built-in', 'Half heart: Built-in', 'Empty heart: Built-in', 'Rupee: Built-in', 'Small key: Built-in', 'Boss key: Built-in']
const MIXED: HudSettings = { icons: { rupee: heroIcon(16, 0), bossKey: heroIcon(32, 0) }, padCounters: true }

it('shows the drawn icons of a project without settings', async () => {
  const menu = await openPlayerMenu()
  expect(menu.rows()).toEqual(BUILT_IN)
  expect(menu.customIcons()).toEqual([])
  expect(menu.sample().findText('42')).not.toBeNull()
  expect(menu.editor.isButtonDisabled('Reset all')).toBe(true)
})

it('shows a chosen frame at once and stores it for this project only', async () => {
  const menu = await openPlayerMenu()
  await menu.choose('Rupee', [16, 0])
  expect(menu.rows()).toContain('Rupee: Hero')
  expect(menu.customIcons()).toEqual(['rupees'])
  expect(menu.api.calls.filter(({ method }) => method !== 'GET')).toEqual([])

  await menu.save()
  const [saved] = menu.api.requests<HudSettings>(SAVE_HUD)
  expect(Object.keys(saved.icons!)).toEqual(['rupee'])
  expect(getSpriteFrameSourceRect(saved.icons!.rupee!.frame, 16, 16)).toEqual({ x: 16, y: 0, width: 16, height: 16 })
  expect(menu.api.calls.filter(({ method }) => method !== 'GET')).toHaveLength(1)
  expect(menu.editor.openDialogs()).toEqual([])

  await menu.open()
  expect(menu.rows()).toContain('Rupee: Hero')
  expect(menu.customIcons()).toEqual(['rupees'])
})

it('restores one of several icons and keeps the options', async () => {
  const menu = await openPlayerMenu({ settings: MIXED })
  expect(menu.customIcons().toSorted()).toEqual(['bossKey', 'rupees'])
  await menu.editor.clickButton('Restore Rupee')
  expect(menu.rows()).toEqual([...BUILT_IN.slice(0, 5), 'Boss key: Hero'])
  expect(menu.customIcons()).toEqual(['bossKey'])
  await menu.save()
  expect(menu.api.requests(SAVE_HUD)).toEqual([{ icons: { bossKey: MIXED.icons!.bossKey }, padCounters: true }])
})

it('resets everything only when it is saved', async () => {
  const menu = await openPlayerMenu({ settings: MIXED })
  await menu.editor.clickButton('Reset all')
  expect(menu.rows()).toEqual(BUILT_IN)
  expect(menu.customIcons()).toEqual([])
  await menu.editor.clickButton('Cancel')
  await menu.editor.wait(500)
  expect(menu.api.calls.filter(({ method }) => method !== 'GET')).toEqual([])

  await menu.open()
  expect(menu.rows()).toContain('Rupee: Hero')
  await menu.editor.clickButton('Reset all')
  await menu.save()
  expect(menu.api.requests(RESET_HUD)).toHaveLength(1)
  expect(menu.api.data.projects[0].hudSettings).toBeNull()
  await menu.open()
  expect(menu.rows()).toEqual(BUILT_IN)
})

it('keeps the changes when saving fails, and can try again', async () => {
  const menu = await openPlayerMenu()
  menu.api.when(SAVE_HUD, { status: 500 })
  await menu.choose('Small key', [0, 0])
  await menu.save()
  expect(menu.editor.openDialogs()).toEqual(['Configure Player Menu'])
  expect(menu.dialog().querySelector('[role="alert"]')?.textContent).toContain('Could not save the player menu.')
  expect(menu.rows()).toContain('Small key: Hero')

  menu.api.when(SAVE_HUD, {})
  await menu.save()
  expect(menu.editor.openDialogs()).toEqual([])
  expect(Object.keys(menu.api.data.projects[0].hudSettings!.icons!)).toEqual(['smallKey'])
})

describe('the options', () => {
  const shown = ({ sample }: Awaited<ReturnType<typeof openPlayerMenu>>) => {
    const { count, findText } = sample()
    return { health: count('red', HUD_REGIONS.hearts) > 0, keys: count('gold', HUD_REGIONS.smallKeys) > 0, bossKey: count('gold', HUD_REGIONS.bossKey) > 0, rupees: count('green', HUD_REGIONS.rupees) > 0, has: findText }
  }

  it('change the sample at once and are stored if they differ from the default', async () => {
    const menu = await openPlayerMenu()
    expect(shown(menu)).toMatchObject({ health: true, keys: true, bossKey: true, rupees: true })
    await menu.toggle('Health')
    await menu.toggle('Keys')
    expect(shown(menu)).toMatchObject({ health: false, keys: false, bossKey: false, rupees: true })
    await menu.toggle('Leading zeros, like 0042')
    expect(shown(menu).has('0042')).not.toBeNull()
    await menu.toggle('Health')
    await menu.save()
    expect(menu.api.requests(SAVE_HUD)).toEqual([{ showKeys: false, padCounters: true }])

    await menu.open()
    expect(menu.switches()).toEqual({ Health: true, Rupees: true, Keys: false, 'Zero small keys outside of dungeons': false, 'Leading zeros, like 0042': true })
    await menu.editor.clickButton('Reset all')
    expect(menu.switches()).toEqual({ Health: true, Rupees: true, Keys: true, 'Zero small keys outside of dungeons': false, 'Leading zeros, like 0042': false })
    await menu.editor.clickButton('Cancel')
    await menu.editor.wait(500)
    expect(menu.api.data.projects[0].hudSettings).toEqual({ showKeys: false, padCounters: true })
  })

  it('show items in the slots of the sample, and empty slots with "Zero"', async () => {
    const menu = await openPlayerMenu()
    const filled = () => menu.sample().count('light', HUD_REGIONS.slots) > 0
    expect(filled()).toBe(true)
    await menu.editor.clickButton('Zero')
    expect(filled()).toBe(false)
    await menu.editor.clickButton('Large numbers')
    expect(filled()).toBe(true)
  })

  it('can be tried with zero and with large numbers', async () => {
    const menu = await openPlayerMenu()
    await menu.editor.clickButton('Zero')
    expect(shown(menu)).toMatchObject({ health: false, keys: false })
    await menu.toggle('Zero small keys outside of dungeons')
    expect(shown(menu).keys).toBe(true)
    await menu.toggle('Leading zeros, like 0042')
    expect([shown(menu).has('0000'), shown(menu).has('00')]).not.toContain(null)
    await menu.editor.clickButton('Large numbers')
    expect([shown(menu).has('9999'), shown(menu).has('99+')]).not.toContain(null)
    // 16.5 of 20 hearts, in two rows.
    const { x, y, width } = HUD_REGIONS.hearts
    const [upper, lower] = [0, 7].map((offset) => menu.sample().count('red', { x, y: y + offset, width, height: 7 }))
    expect(lower).toBeGreaterThan(upper / 2)
    expect(lower).toBeLessThan(upper)
  })
})

describe('without the sprite of an icon', () => {
  it('names the lost one, draws the built-in icon and can restore it', async () => {
    const lost = { ...heroIcon(0, 0), spriteId: 999 }
    const menu = await openPlayerMenu({ settings: { icons: { rupee: lost, bossKey: heroIcon(0, 0) } } })
    expect(menu.rows()).toContain('Rupee: Its sprite was deleted')
    expect(menu.customIcons()).toEqual(['bossKey'])
    await menu.editor.clickButton('Restore Rupee')
    expect(menu.rows()).toContain('Rupee: Built-in')
  })

  it('still shows the icons and can reset them in a project without sprites', async () => {
    const menu = await openPlayerMenu({ settings: MIXED, hasSprites: false })
    expect(menu.editor.hasText('To use your own icons, import a sprite with Assets → Import Sprite… first.')).toBe(true)
    expect(menu.editor.isButtonDisabled('Choose Rupee')).toBe(true)
    expect(menu.sample().findText('0042')).not.toBeNull()
    await menu.editor.clickButton('Reset all')
    await menu.save()
    expect(menu.api.data.projects[0].hudSettings).toBeNull()
  })
})

it('opens and closes with the keyboard', async () => {
  const menu = await openPlayerMenu()
  const press = (key: string) => act(async () => {
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  })
  await press('Escape')
  await menu.editor.wait(500)
  expect(menu.editor.openDialogs()).toEqual([])

  await menu.editor.clickButton('Player')
  await menu.editor.wait(500)
  await press('ArrowDown')
  expect(document.activeElement?.textContent).toBe('Configure Player Menu…')
  await press('Enter')
  await menu.editor.wait(500)
  expect(menu.editor.openDialogs()).toEqual(['Configure Player Menu'])
  expect(menu.dialog().contains(document.activeElement)).toBe(true)
})
