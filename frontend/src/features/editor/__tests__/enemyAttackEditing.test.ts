// @vitest-environment happy-dom
import { act } from 'react'
import { expect, it } from 'vitest'
import type { SpriteAction } from '../model/spriteActions'
import type { EnemyAttack } from '../model/types'
import { stubCanvas } from './harness/canvasStub'
import { required } from './harness/elements'
import { HERO_ID, makeEnemyType } from './harness/fixtures'
import { SWING, STAB, VILLAIN_ID } from './harness/playerDialog'
import { renderEditor } from './harness/renderEditor'
import { createSpriteDialogDriver, makeFrame, makeSprite, makeState, setHero } from './harness/spriteDialog'

const BITE: EnemyAttack = {
  id: 'bite', name: 'Bite', range: 1, cooldown: 500,
  sequence: [{ type: 'action', spriteActionId: 'swing', damage: 2, contactAreas: { d2: { x: 0, y: 16, width: 16, height: 8 } } }],
}

/** A project with the enemy "Slime". Its sprite "Villain" is not the one of the player. */
async function openProject({ attacks = [] as EnemyAttack[], actions = [SWING, STAB] as SpriteAction[] } = {}) {
  const app = await renderEditor({
    data: (data) => {
      const states = [makeState('idle', [makeFrame(0, 0)])]
      setHero(data, makeSprite(HERO_ID, 'Hero', states), makeSprite(VILLAIN_ID, 'Villain', states, { actions }))
      const slime = makeEnemyType('7', 'Slime', { spriteId: VILLAIN_ID })
      data.enemyTypes = [{ ...slime, config: { ...slime.config, attacks } }]
    },
  })
  stubCanvas()
  const { editor, api } = app
  const dialog = () => required(document.querySelector('[role="dialog"]'), 'dialog')
  /** The text without the names of the symbols in it. */
  const textOf = (element: Element) => {
    const copy = element.cloneNode(true) as Element
    for (const icon of copy.querySelectorAll('svg')) icon.remove()
    return copy.textContent
  }
  const field = (label: string) => required(dialog().querySelector<HTMLInputElement>(`input[aria-label="${label}"]`), `field "${label}"`)
  return {
    ...app,
    field,
    openAttacks: async () => {
      await editor.openMenu('Enemies', 'Configure Enemies…')
      await editor.wait(500)
      await act(async () => required([...dialog().querySelectorAll<HTMLElement>('[role="tab"]')].find((tab) => textOf(tab) === 'Attacks'), 'tab "Attacks"').click())
    },
    show: (name: string) => act(async () => {
      required([...dialog().querySelectorAll('button')].find((button) => (button.getAttribute('aria-label') ?? textOf(button)) === name), `button "${name}"`).click()
    }),
    enter: (label: string, value: string) => act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field(label), value)
      field(label).dispatchEvent(new Event('input', { bubbles: true }))
    }),
    async choose(label: string, option: string) {
      const select = required(dialog().querySelector(`[role="combobox"][aria-label="${label}"]`), label)
      await act(async () => { select.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })) })
      await act(async () => required([...document.querySelectorAll<HTMLElement>('[role="option"]')].find(({ textContent }) => textContent === option), option).click())
      await editor.wait(500)
    },
    save: async () => {
      await editor.clickButton('Save Changes')
      await editor.wait(1000)
    },
    entries: () => [...dialog().querySelectorAll('button[aria-label^="Entry "]')].map((button) => button.getAttribute('aria-label')),
    mark: (tab: string) => [...dialog().querySelectorAll('[role="tab"]')].find((element) => textOf(element) === tab)?.querySelector('title')?.textContent ?? null,
    stored: () => api.data.enemyTypes[0].config.attacks,
  }
}

it('TESS-414: builds an attack of an action, a pause and another action, and shows it when it is opened again', async () => {
  const enemy = await openProject()
  await enemy.openAttacks()
  await enemy.show('New attack')
  await enemy.enter('Attack name', 'Double strike')
  await enemy.enter('Attack range (tiles)', '1.5')
  await enemy.enter('Cooldown (ms)', '2000')
  await enemy.enter('Damage (half hearts)', '2')
  await enemy.show('Step 2')
  await enemy.show('Add contact area')
  await enemy.show('Add pause')
  await enemy.enter('Pause (ms)', '250')
  await enemy.show('Add action')
  await enemy.choose('Animation of Villain', 'Stab')
  await enemy.show('Add contact area')
  await enemy.save()

  const area = { x: 0, y: 16, width: 16, height: 16 }
  expect(enemy.stored()).toEqual([{
    id: expect.any(String), name: 'Double strike', range: 1.5, cooldown: 2000,
    sequence: [
      { type: 'action', spriteActionId: 'swing', damage: 2, contactAreas: { d2: area } },
      { type: 'pause', duration: 250 },
      { type: 'action', spriteActionId: 'stab', damage: 1, contactAreas: { s1: area } },
    ],
  }])

  await enemy.editor.clickButton('Close')
  await enemy.editor.wait(500)
  await enemy.openAttacks()
  expect(enemy.entries()).toEqual(['Entry 1: Swing', 'Entry 2: Pause', 'Entry 3: Stab'])
  expect(['Attack name', 'Attack range (tiles)', 'Cooldown (ms)', 'Damage (half hearts)'].map((label) => enemy.field(label).value)).toEqual(['Double strike', '1.5', '2000', '2'])
})

it('TESS-414: names the enemy before an action that it uses is deleted, and marks the attack afterwards', async () => {
  const enemy = await openProject({ attacks: [BITE] })
  const sprite = createSpriteDialogDriver(enemy.editor)
  await sprite.openEdit('Villain')
  await enemy.editor.clickText('Swing')
  await enemy.editor.clickButton('Delete action Swing')
  await enemy.editor.wait(500)
  await enemy.editor.clickButton('Save')
  await enemy.editor.wait(1000)
  expect(enemy.editor.openDialogs()).toContain('Enemies use what you changed')
  expect(enemy.editor.hasText('Slime, attack “Bite”: The animation “Swing” was deleted.')).toBe(true)
  expect(enemy.api.requests(`PUT /api/tilesets/${VILLAIN_ID}`)).toEqual([])

  await enemy.editor.clickButton('Save anyway')
  await enemy.editor.wait(1000)
  expect(enemy.api.requests(`PUT /api/tilesets/${VILLAIN_ID}`)).toHaveLength(1)
  await enemy.openAttacks()
  expect(enemy.mark('Attacks')).toBe('Needs a repair')
  expect(enemy.entries()).toEqual(['Entry 1: Missing animation'])
})

it('TESS-414: asks to move or remove the areas of another animation before saving', async () => {
  const enemy = await openProject({ attacks: [BITE] })
  await enemy.openAttacks()
  await enemy.choose('Animation of Villain', 'Stab')
  expect(enemy.mark('Attacks')).toBe('Needs a correction')
  await enemy.show('Character')
  await enemy.save()
  expect(enemy.stored()).toEqual([BITE])
  expect(document.activeElement?.id).toBe('enemy-field-contactAreas')

  await enemy.show('Use 16×8 px at 0, 16 for step 1')
  expect(enemy.mark('Attacks')).toBeNull()
  await enemy.save()
  expect(enemy.stored()).toEqual([{ ...BITE, sequence: [{ ...BITE.sequence[0], spriteActionId: 'stab', contactAreas: { s1: { x: 0, y: 16, width: 16, height: 8 } } }] }])
})
