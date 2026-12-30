// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import type { EnemyTypeRequest } from '../model/types'
import { makePng, stubCanvas } from './harness/canvasStub'
import { inputWithCaption, required } from './harness/elements'
import { type EditorData, HERO_ID, makeAudioClip, makeEnemyType } from './harness/fixtures'
import { renderEditor } from './harness/renderEditor'
import { createSpriteDialogDriver, makeFrame, makeSprite, makeState, setHero } from './harness/spriteDialog'

const CREATE = 'POST /api/projects/1/enemy-types'
const UPDATE = 'PUT /api/enemy-types/7'
const DELETE = 'DELETE /api/enemy-types/7'
const VILLAIN_ID = 31

/** Opens the dialog of a project with the sprites "Hero" and "Villain". */
async function openEnemies(changeData?: (data: EditorData) => void) {
  const app = await renderEditor({
    data: (data) => {
      const states = [makeState('walk_down', [makeFrame(0, 0)])]
      setHero(data, makeSprite(HERO_ID, 'Hero', states), makeSprite(VILLAIN_ID, 'Villain', states))
      changeData?.(data)
    },
  })
  stubCanvas({ sizes: { 'blob:Slime.png': { width: 64, height: 32 } } })
  const { editor } = app
  const open = async () => {
    await editor.openMenu('Enemies', 'Configure Enemies…')
    await editor.wait(500)
  }
  await open()

  const dialog = () => required(document.querySelector('[role="dialog"]'), 'dialog')
  const input = (label: string) => inputWithCaption(dialog(), label)
  const enter = (label: string, value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input(label), value)
    input(label).dispatchEvent(new Event('input', { bubbles: true }))
  })
  return {
    ...app,
    open,
    enter,
    enterSpeed: (value: string) => enter('Move speed (tiles / s)', value),
    async click(name: string) {
      await editor.clickButton(name)
      await editor.wait(1000)
    },
    async chooseOption(...names: string[]) {
      await editor.clickButton('Enemy options')
      for (const name of names) await editor.clickMenuItem(name)
      await editor.wait(1000)
    },
    rows: () => [...dialog().querySelectorAll('[role="group"][aria-label="Enemies"] button')].map(({ textContent }) => textContent),
    settings: () => ({
      name: input('Enemy name').value,
      sprite: dialog().querySelector('[role="combobox"]')!.textContent,
      speed: input('Move speed (tiles / s)').value,
      box: ['Width (px)', 'Height (px)', 'Offset X (px)', 'Offset Y (px)'].map((label) => input(label).value),
    }),
    error: () => dialog().querySelector('[role="alert"]')?.textContent ?? null,
  }
}

const withSlime = (data: EditorData) => { data.enemyTypes = [makeEnemyType('7', 'Slime')] }
const withTwo = (data: EditorData) => { data.enemyTypes = [makeEnemyType('7', 'Slime'), makeEnemyType('8', 'Bat')] }

describe('TESS-408: saving', () => {
  it('creates an enemy and shows the same values when it is opened again', async () => {
    const enemies = await openEnemies()
    await enemies.click('New enemy')
    await enemies.enter('Enemy name', 'Slime')
    await enemies.editor.chooseInDialog('Villain')
    await enemies.editor.wait(500)
    await enemies.enterSpeed('1.5')
    await enemies.enter('Width (px)', '8')
    await enemies.enter('Offset Y (px)', '0')
    await enemies.click('Save Changes')

    expect(enemies.api.requests<EnemyTypeRequest>(CREATE)).toEqual([
      { name: 'Slime', spriteId: VILLAIN_ID, config: { moveSpeed: 1.5, collisionBox: { width: 8, height: 10, offsetX: 2, offsetY: 0 }, movement: { type: 'wander', radius: 3 }, touchDamage: 1, hitPoints: 1, immuneTags: [], senses: null, attacks: [], sounds: {}, drops: { heart: 0, rupee1: 0, rupee5: 0, rupee10: 0 } } },
    ])
    expect(enemies.rows()).toEqual(['Slime'])
    const saved = enemies.settings()
    await enemies.click('Close')
    expect(enemies.editor.openDialogs()).toEqual([])
    await enemies.open()
    expect(enemies.settings()).toEqual(saved)
    expect(saved).toEqual({ name: 'Slime', sprite: 'Villain', speed: '1.5', box: ['8', '10', '2', '0'] })
  })

  it('changes a new enemy after it was stored, instead of creating it twice', async () => {
    const enemies = await openEnemies()
    await enemies.click('New enemy')
    await enemies.click('Save Changes')
    await enemies.enterSpeed('4')
    await enemies.click('Save Changes')
    expect(enemies.api.requests(CREATE)).toHaveLength(1)
    expect(enemies.api.data.enemyTypes).toMatchObject([{ name: 'Enemy 1', config: { moveSpeed: 4 } }])
  })

  it('keeps the draft and shows the cause if saving fails', async () => {
    const enemies = await openEnemies(withSlime)
    enemies.api.when(UPDATE, { status: 400, body: { message: 'The sprite belongs to another project.' } })
    await enemies.enterSpeed('4')
    await enemies.click('Save Changes')
    expect(enemies.error()).toBe('Could not save the enemy. The sprite belongs to another project.')
    expect(enemies.settings().speed).toBe('4')

    enemies.api.when(UPDATE, {})
    await enemies.click('Save Changes')
    expect(enemies.error()).toBeNull()
    expect(enemies.api.data.enemyTypes[0].config.moveSpeed).toBe(4)
  })

  it('does not save invalid values and moves the focus to the field', async () => {
    const enemies = await openEnemies(withSlime)
    await enemies.enter('Width (px)', '0')
    await enemies.click('Save Changes')
    expect(enemies.api.requests(UPDATE)).toEqual([])
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Width (px)')
  })
})

describe('TESS-410: movement', () => {
  it('shows the values of the chosen movement and stores them', async () => {
    const enemies = await openEnemies(withSlime)
    const field = (label: string) => document.querySelector<HTMLElement>(`[role="dialog"] [aria-label="${label}"]`)
    const choose = async (label: string, option: string) => {
      await act(async () => { required(document.querySelector(`[role="dialog"] [role="combobox"][aria-label="${label}"]`), label).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })) })
      const options = [...document.querySelectorAll<HTMLElement>('[role="option"]')]
      await act(async () => required(options.find(({ textContent }) => textContent === option), option).click())
      await enemies.editor.wait(500)
    }
    const shown = () => ['Wander radius (tiles)', 'Patrol direction', 'Patrol distance (tiles)', 'Move speed (tiles / s)'].filter((label) => field(label) !== null)
    expect(shown()).toEqual(['Wander radius (tiles)', 'Move speed (tiles / s)'])

    await choose('Movement', 'Stand')
    expect(shown()).toEqual([])
    await choose('Movement', 'Patrol')
    expect(shown()).toEqual(['Patrol direction', 'Patrol distance (tiles)', 'Move speed (tiles / s)'])
    await choose('Patrol direction', 'Vertical')
    await enemies.enter('Patrol distance (tiles)', '4')
    await enemies.click('Save Changes')
    expect(enemies.api.data.enemyTypes[0].config).toMatchObject({ moveSpeed: 2, movement: { type: 'patrol', axis: 'vertical', distance: 4 } })
  })
})

describe('TESS-411: fight', () => {
  it('stores damage, hit points and immunity, and suggests the tags of the project', async () => {
    const enemies = await openEnemies((data) => {
      withSlime(data)
      data.projects[0].equipment = {
        revision: 1, items: [],
        actionSets: ['blade', 'fire', 'blade'].map((contactTag, index) => ({ id: `a${index}`, name: contactTag, behavior: { type: 'directional_contact', contactTag, damage: 1, contactAreas: {} } })),
      }
    })
    const field = (label: string) => required(document.querySelector<HTMLElement>(`[role="dialog"] [aria-label="${label}"]`), label)
    const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')]
    const openList = (label: string) => act(async () => {
      field(label).focus()
      field(label).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))
      if (field(label).tagName === 'INPUT') field(label).click()
    })
    const choose = (option: string) => act(async () => required(options().find(({ textContent }) => textContent === option), option).click())

    await enemies.enter('Damage on touch (half hearts)', '3')
    await enemies.enter('Hit points', '12')
    await openList('Immune to contact tags')
    expect(options().map(({ textContent }) => textContent)).toEqual(['blade', 'fire'])
    await choose('fire')
    // Typed, and never confirmed with Enter.
    await enemies.enter('Immune to contact tags', ' ice ')
    await act(async () => field('Immune to contact tags').blur())
    expect(document.querySelector('[role="dialog"] [aria-label="Returns"]')).toBeNull()
    await enemies.editor.wait(500)
    await enemies.click('Save Changes')
    expect(enemies.api.data.enemyTypes[0].config).toMatchObject({ touchDamage: 3, hitPoints: 12, immuneTags: ['fire', 'ice'] })
  })
})

describe('TESS-412: senses', () => {
  it('are off at first, and stored with a second range that is not smaller', async () => {
    const enemies = await openEnemies(withSlime)
    const field = (label: string) => document.querySelector<HTMLElement>(`[role="dialog"] [aria-label="${label}"]`)
    const check = (label: string) => act(async () => {
      required([...document.querySelectorAll('[role="dialog"] label')].find(({ textContent }) => textContent === label), label).querySelector('input')!.click()
    })
    expect(field('Range (tiles)')).toBeNull()
    await check('Notices the player')
    await enemies.enter('Range (tiles)', '8')
    expect(field('Gives up at (tiles)')).toMatchObject({ value: '8' })
    await enemies.enter('Gives up at (tiles)', '7')
    expect(field('Gives up at (tiles)')?.getAttribute('aria-invalid')).toBe('true')
    await enemies.enter('Gives up at (tiles)', '10')
    await check('Needs a clear view')
    await enemies.enter('Speed while following (tiles / s)', '4')
    await enemies.click('Save Changes')
    expect(enemies.api.data.enemyTypes[0].config.senses).toEqual({ range: 8, giveUpRange: 10, needsClearView: false, reaction: 'follow', followSpeed: 4 })
  })
})

it('TESS-413: attacks are kept when something else is saved', async () => {
  const attacks = [{ id: 'a', name: 'Bite', range: 1.5, cooldown: 800, sequence: [{ type: 'pause' as const, duration: 200 }, { type: 'action' as const, spriteActionId: 'bite', damage: 2, contactAreas: {} }] }]
  const enemies = await openEnemies((data) => {
    withSlime(data)
    data.enemyTypes[0].config.attacks = attacks
  })
  await enemies.enter('Enemy name', 'Ooze')
  await enemies.click('Save Changes')
  expect(enemies.api.data.enemyTypes[0]).toMatchObject({ name: 'Ooze', config: { attacks } })
})

describe('TESS-408: duplicating and deleting', () => {
  it('stores a copy as another enemy', async () => {
    const enemies = await openEnemies(withSlime)
    await enemies.chooseOption('Duplicate enemy')
    expect(enemies.rows()).toEqual(['Slime', 'Slime copy 1'])
    await enemies.click('Save Changes')
    expect(enemies.api.data.enemyTypes.map(({ name }) => name)).toEqual(['Slime', 'Slime copy 1'])
  })

  it('deletes only after the second click and shows the next enemy', async () => {
    const enemies = await openEnemies(withTwo)
    await enemies.chooseOption('Delete enemy')
    expect(enemies.api.requests(DELETE)).toHaveLength(0)
    await enemies.editor.clickMenuItem('Delete "Slime"? This cannot be undone.')
    await enemies.editor.wait(1000)
    expect(enemies.rows()).toEqual(['Bat'])
    expect(enemies.settings().name).toBe('Bat')
    expect(enemies.api.data.enemyTypes.map(({ name }) => name)).toEqual(['Bat'])
  })

  it('shows the maps that still use the enemy', async () => {
    const enemies = await openEnemies((data) => {
      withSlime(data)
      data.maps[1].enemies = [{ id: 'e1', enemyTypeId: '7', x: 1, y: 1, facing: 'down', returns: 'on_room_exit' }]
    })
    await enemies.chooseOption('Delete enemy', 'Delete "Slime"? This cannot be undone.')
    expect(enemies.error()).toBe('Could not delete the enemy. Enemy type "Slime" is still used on these maps: Forest. Remove these enemies first.')
    expect(enemies.rows()).toEqual(['Slime'])
  })
})

describe('TESS-408: unsaved changes', () => {
  it.each([
    ['closing', 'Cancel'],
    ['selecting another enemy', 'Bat'],
    ['creating one', 'New enemy'],
  ])('asks before they are lost by %s', async (_name, button) => {
    const enemies = await openEnemies(withTwo)
    await enemies.enterSpeed('4')
    await enemies.click(button)
    expect(enemies.editor.openDialogs()).toEqual(['Configure Enemies', 'Discard changes?'])
    await enemies.click('Keep editing')
    expect(enemies.settings()).toMatchObject({ name: 'Slime', speed: '4' })

    await enemies.click(button)
    await enemies.click('Discard')
    if (button === 'Cancel') expect(enemies.editor.openDialogs()).toEqual([])
    else expect(enemies.settings()).toMatchObject({ name: button === 'Bat' ? 'Bat' : 'Enemy 1', speed: '2' })
    expect(enemies.api.requests(UPDATE)).toEqual([])
  })
})

it('TESS-408: leads to the sprite import and starts a new enemy with the imported sprite', async () => {
  const enemies = await openEnemies((data) => {
    data.projects[0].playerConfig = null
    data.tilesets = data.tilesets.filter(({ assetType }) => assetType !== 'character')
  })
  expect(enemies.editor.hasText('An enemy needs a sprite')).toBe(true)
  await enemies.click('Import sprite')
  const sprite = createSpriteDialogDriver(enemies.editor)
  await sprite.chooseFile(makePng('Slime.png'))
  await sprite.clickSheet([16, 0])
  await enemies.click('Save')
  expect(enemies.editor.openDialogs()).toEqual(['Configure Enemies'])

  await enemies.click('New enemy')
  expect(enemies.settings().sprite).toBe('Slime')
  await enemies.click('Save Changes')
  const imported = enemies.api.data.tilesets.find(({ name }) => name === 'Slime')!
  expect(enemies.api.data.enemyTypes).toMatchObject([{ name: 'Enemy 1', spriteId: imported.id }])
})

it('TESS-483: an enemy has its own sounds, which start with the ones of the project', async () => {
  const enemies = await openEnemies((data) => {
    withSlime(data)
    data.audioClips.push(makeAudioClip('squeak', 'Squeak', 'effect'), makeAudioClip('roar', 'Roar', 'effect'))
    data.projects[0].sounds = { enemyHurt: 'custom:squeak' }
  })
  const field = () => required([...document.querySelectorAll<HTMLElement>('[role="dialog"] [role="combobox"]')].find(({ textContent }) => /Squeak|Roar/.test(textContent ?? '')), 'sound')
  expect(document.querySelector('[role="group"][aria-label="Sounds"]')!.textContent).toContain('Project defaults')
  await act(async () => document.querySelector<HTMLElement>('[role="group"][aria-label="Sounds"] button')!.click())
  expect(field().textContent).toBe('Project default (Squeak)')
  await act(async () => { field().dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })) })
  await act(async () => required([...document.querySelectorAll<HTMLElement>('[role="option"]')].find(({ textContent }) => textContent === 'Roar'), 'Roar').click())
  await enemies.click('Save Changes')
  expect(enemies.api.requests<EnemyTypeRequest>(UPDATE).at(-1)!.config.sounds).toEqual({ enemyHurt: 'custom:roar' })
})
