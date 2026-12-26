import { act } from 'react'
import type { Equipment, Loadout } from '../../model/equipment'
import type { SpriteAction } from '../../model/spriteActions'
import type { PlayerConfig } from '../../model/types'
import { stubCanvas } from './canvasStub'
import { inputWithCaption, required } from './elements'
import { type EditorData, HERO_ID } from './fixtures'
import { renderEditor } from './renderEditor'
import { makeFrame, makeSprite, makeState, setHero } from './spriteDialog'

export const SAVE_PLAYER = 'PUT /api/projects/1/player-config'
export const SAVE_SETUP = 'PUT /api/projects/1/player-setup'
export const VILLAIN_ID = 31

export const SWING: SpriteAction = {
  id: 'swing', name: 'Swing',
  sequences: {
    down: { steps: [{ id: 'd1', duration: 100, body: null, held: null }, { id: 'd2', duration: 200, body: null, held: null }] },
    right: { steps: [{ id: 'r1', duration: 100, body: null, held: null }] },
    left: { mirrorOf: 'right' },
  },
}
export const STAB: SpriteAction = { id: 'stab', name: 'Stab', sequences: { down: { steps: [{ id: 's1', duration: 100, body: null, held: null }] } } }
const actionSet = (id: string, name: string, contactAreas = {}) => (
  { id, name, behavior: { type: 'directional_contact' as const, contactTag: id, damage: 1, contactAreas } }
)
export const EQUIPMENT: Equipment = {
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
export const LOADOUT: Loadout = {
  actionBindings: [{ actionSetId: 'slash', spriteActionId: 'swing' }], ownedItemIds: ['sword', 'stick'], startingSlots: ['sword', null],
}
export const PLAYER: PlayerConfig = {
  spriteId: HERO_ID, moveSpeed: 5, pushDuration: 0.15, invincibleDuration: 0.8, collisionBox: { width: 8, height: 6, offsetX: 4, offsetY: 3 },
}

/** The text without the names of the symbols in it. */
function textOf(element: Element) {
  const copy = element.cloneNode(true) as Element
  for (const icon of copy.querySelectorAll('svg')) icon.remove()
  return copy.textContent
}

export type PlayerDialogOptions = { /** Changes the other data of the project. */ changeData?: (data: EditorData) => void; blockedColors?: string[]; equipment?: Equipment; loadout?: Loadout; heroActions?: SpriteAction[]; villainActions?: SpriteAction[]; /** Of the first item. */ icon?: Equipment['items'][number]['icon'] }

/** Opens "Configure Player" of a project with two items. "Hero" has the actions "Swing" and "Stab", "Villain" has none. */
export async function openPlayer({ changeData, blockedColors, equipment = EQUIPMENT, loadout = LOADOUT, heroActions = [SWING, STAB], villainActions = [], icon }: PlayerDialogOptions = {}) {
  const app = await renderEditor({
    data: (data) => {
      changeData?.(data)
      Object.assign(data.projects[0], {
        playerConfig: { ...PLAYER, loadout },
        equipment: icon ? { ...equipment, items: equipment.items.map((item, index) => (index === 0 ? { ...item, icon } : item)) } : equipment,
      })
      const states = [makeState('idle', [makeFrame(0, 0)])]
      setHero(data, makeSprite(HERO_ID, 'Hero', states, { actions: heroActions, blockedColors }), makeSprite(VILLAIN_ID, 'Villain', states, { actions: villainActions }))
    },
  })
  const canvas = stubCanvas()
  const { editor } = app
  const open = async () => {
    await editor.clickButton('Player')
    // The entry has a longer text while an item needs a repair.
    const entry = [...document.querySelectorAll('[role="menuitem"]')].find(({ textContent }) => textContent?.startsWith('Configure player…'))
    await editor.clickMenuItem(required(entry, 'menu item "Configure player…"').textContent!)
    await editor.wait(500)
  }
  await open()

  const dialog = () => required(document.querySelector('[role="dialog"]'), 'dialog')
  const tabs = () => [...dialog().querySelectorAll<HTMLElement>('[role="tab"]')]
  const nameOf = (element: Element) => element.getAttribute('aria-label')
    ?? (element.getAttribute('aria-labelledby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
  const select = (label: string) => required([...dialog().querySelectorAll('[role="combobox"]')].find((element) => nameOf(element).startsWith(label)), `select "${label}"`)
  const field = (label: string) => required(
    dialog().querySelector<HTMLInputElement>(`input[aria-label="${label}"]`), `field "${label}"`,
  )
  const areaElement = (label: string) => dialog().querySelector<HTMLElement>(`[aria-label^="${label}:"]`)

  const groupHeader = (title: string) => required(
    [...dialog().querySelectorAll<HTMLElement>('button[aria-expanded]')].find((button) => textOf(button)?.startsWith(title)), `group "${title}"`,
  )

  return {
    ...app,
    canvas,
    open,
    tabs,
    dialog,
    section: () => textOf(required(dialog().querySelector('[role="tab"][aria-selected="true"]'), 'open section')),
    /** Clicks a tab, a row or another button. */
    show: (name: string) => act(async () => {
      required([...dialog().querySelectorAll('button')].find((button) => (button.getAttribute('aria-label') ?? textOf(button)) === name), `button "${name}"`).click()
    }),
    /** Opens a menu of the inspector, e.g. "Item options". */
    openOptions: (name: string) => act(async () => { required(dialog().querySelector<HTMLElement>(`button[aria-label="${name}"]`), name).click() }),
    /** The entries of the open menu. */
    options: () => [...document.querySelectorAll('[role="menuitem"]')].map(({ textContent }) => textContent),
    /** Chooses an entry by the start of its text. */
    async chooseOption(name: string) {
      await act(async () => {
        required([...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(({ textContent }) => textContent?.startsWith(name)), `option "${name}"`).click()
      })
      await editor.wait(500)
    },
    /** Opens or closes a group of the inspector. */
    toggleGroup: (title: string) => act(async () => { groupHeader(title).click() }),
    /** What the header of a group tells. */
    group: (title: string) => {
      const header = groupHeader(title)
      return { isOpen: header.getAttribute('aria-expanded') === 'true', text: textOf(header), mark: header.querySelector('title')?.textContent ?? null }
    },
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
    /** The text field with this label. */
    field,
    enter: (label: string, value: string) => act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field(label), value)
      field(label).dispatchEvent(new Event('input', { bubbles: true }))
    }),
    areaElement,
    toggleOwned: (name: string) => act(async () => {
      required([...dialog().querySelectorAll('label')].find(({ textContent }) => textContent === name), name).querySelector('input')!.click()
    }),
    pressed: () => [...dialog().querySelectorAll('button[aria-pressed="true"]')].map((button) => button.getAttribute('aria-label') ?? textOf(button)),
    area: (label: string) => areaElement(label)?.getAttribute('aria-label') ?? null,
    mark: (tab: string) => tabs().find(({ textContent }) => textContent?.startsWith(tab))!.querySelector('title')?.textContent ?? null,
    async save(button = 'Save Changes') {
      await editor.clickButton(button)
      await editor.wait(1000)
    },
  }
}
