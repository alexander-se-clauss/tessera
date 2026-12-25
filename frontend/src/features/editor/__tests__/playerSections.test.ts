// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { Equipment, Loadout } from '../model/equipment'
import type { SpriteAction } from '../model/spriteActions'
import type { PlayerConfig } from '../model/types'
import { stubCanvas } from './harness/canvasStub'
import { inputWithCaption, required } from './harness/elements'
import { HERO_ID } from './harness/fixtures'
import { renderEditor } from './harness/renderEditor'
import { makeFrame, makeSprite, makeState, setHero } from './harness/spriteDialog'

const SAVE_PLAYER = 'PUT /api/projects/1/player-config'
const SAVE_SETUP = 'PUT /api/projects/1/player-setup'
const VILLAIN_ID = 31

const SWING: SpriteAction = {
  id: 'swing', name: 'Swing',
  sequences: {
    down: { steps: [{ id: 'd1', duration: 100, body: null, held: null }, { id: 'd2', duration: 200, body: null, held: null }] },
    right: { steps: [{ id: 'r1', duration: 100, body: null, held: null }] },
    left: { mirrorOf: 'right' },
  },
}
const STAB: SpriteAction = { id: 'stab', name: 'Stab', sequences: { down: { steps: [{ id: 's1', duration: 100, body: null, held: null }] } } }
const actionSet = (id: string, name: string, contactAreas = {}) => (
  { id, name, behavior: { type: 'directional_contact' as const, contactTag: id, damage: 1, contactAreas } }
)
const EQUIPMENT: Equipment = {
  revision: 4,
  items: [
    { id: 'sword', name: 'Iron sword', icon: { spriteId: HERO_ID, frame: makeFrame(32, 16) }, actionSetId: 'slash' },
    { id: 'stick', name: 'Wooden stick', icon: null, actionSetId: 'poke' },
  ],
  actionSets: [
    actionSet('slash', 'Slash', { d2: { x: 0, y: 16, width: 16, height: 8 }, r1: { x: 16, y: 2, width: 10, height: 12 } }),
    actionSet('poke', 'Poke'),
  ],
}
const LOADOUT: Loadout = {
  actionBindings: [{ actionSetId: 'slash', spriteActionId: 'swing' }], ownedItemIds: ['sword', 'stick'], startingSlots: ['sword', null],
}
const PLAYER: PlayerConfig = {
  spriteId: HERO_ID, moveSpeed: 5, collisionBox: { width: 8, height: 6, offsetX: 4, offsetY: 3 }, mirrorMovements: { leftToRight: false, rightToLeft: false },
}

/** The text without the names of the symbols in it. */
function textOf(element: Element) {
  const copy = element.cloneNode(true) as Element
  for (const icon of copy.querySelectorAll('svg')) icon.remove()
  return copy.textContent
}

type Options = { equipment?: Equipment; loadout?: Loadout; heroActions?: SpriteAction[] }

async function openPlayer({ equipment = EQUIPMENT, loadout = LOADOUT, heroActions = [SWING, STAB] }: Options = {}) {
  const app = await renderEditor({
    data: (data) => {
      Object.assign(data.projects[0], { playerConfig: { ...PLAYER, loadout }, equipment })
      const states = [makeState('idle', [makeFrame(0, 0)])]
      setHero(data, makeSprite(HERO_ID, 'Hero', states, { actions: heroActions }), makeSprite(VILLAIN_ID, 'Villain', states))
    },
  })
  stubCanvas()
  const { editor } = app
  const open = async () => {
    await editor.openMenu('Player', 'Configure player…')
    await editor.wait(500)
  }
  await open()

  const dialog = () => required(document.querySelector('[role="dialog"]'), 'dialog')
  const tabs = () => [...dialog().querySelectorAll<HTMLElement>('[role="tab"]')]
  const nameOf = (element: Element) => element.getAttribute('aria-label')
    ?? (element.getAttribute('aria-labelledby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
  const select = (label: string) => required([...dialog().querySelectorAll('[role="combobox"]')].find((element) => nameOf(element).startsWith(label)), `select "${label}"`)

  return {
    ...app,
    open,
    tabs,
    dialog,
    section: () => textOf(required(dialog().querySelector('[role="tab"][aria-selected="true"]'), 'open section')),
    /** Clicks a tab, a row or another button. */
    show: (name: string) => act(async () => {
      required([...dialog().querySelectorAll('button')].find((button) => (button.getAttribute('aria-label') ?? textOf(button)) === name), `button "${name}"`).click()
    }),
    pressKey: (key: string) => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })) }),
    width: () => inputWithCaption(dialog(), 'Width (px)'),
    changeWidth: (value: string) => act(async () => {
      const input = inputWithCaption(dialog(), 'Width (px)')
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }),
    valueOf: (label: string) => select(label).textContent,
    async choose(label: string, option: string) {
      await act(async () => { select(label).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })) })
      const element = required([...document.querySelectorAll<HTMLElement>('[role="option"]')].find(({ textContent }) => textContent === option), `option "${option}"`)
      await act(async () => { element.click() })
      await editor.wait(500)
    },
    toggleOwned: (name: string) => act(async () => {
      required([...dialog().querySelectorAll('label')].find(({ textContent }) => textContent === name), name).querySelector('input')!.click()
    }),
    pressed: () => [...dialog().querySelectorAll('button[aria-pressed="true"]')].map((button) => button.getAttribute('aria-label') ?? textOf(button)),
    area: (label: string) => dialog().querySelector(`[role="img"][aria-label^="${label}"]`)?.getAttribute('aria-label') ?? null,
    mark: (tab: string) => tabs().find(({ textContent }) => textContent?.startsWith(tab))!.querySelector('title')?.textContent ?? null,
    async save(button = 'Save Changes') {
      await editor.clickButton(button)
      await editor.wait(1000)
    },
  }
}

const NO_ITEMS = { equipment: { revision: 0, items: [], actionSets: [] }, loadout: { actionBindings: [], ownedItemIds: [], startingSlots: [null, null] } } satisfies Options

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

describe('items and actions', () => {
  it('shows the steps, the box of the movement and the area that hits', async () => {
    const player = await openPlayer()
    await player.show('Items & Actions')
    expect(player.pressed()).toEqual(['Down', 'Step 1', 'Iron sword'])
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
    expect(player.mark('Items & Actions')).toBe('Missing animation')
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
    expect(player.pressed()).toEqual(['Down', 'Step 1', 'Slot J: Iron sword'])
    await player.show('Slot L: Empty')
    expect(player.pressed()).toEqual(['Down', 'Slot L: Empty'])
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
