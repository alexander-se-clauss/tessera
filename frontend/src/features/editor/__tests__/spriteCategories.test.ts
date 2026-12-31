// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import type { TilesetRequest } from '../tilesets'
import { makePng, stubCanvas } from './harness/canvasStub'
import { required } from './harness/elements'
import { HERO_ID, makeEnemyType, VILLAGE_ID } from './harness/fixtures'
import { renderEditor } from './harness/renderEditor'
import { makeFrame, makeSprite, makeState, openEdit, openImport, save, setHero } from './harness/spriteDialog'
import { openTile } from './harness/tilesetDialog'

const CREATE = 'POST /api/projects/1/tilesets'
const UPDATE = `PUT /api/tilesets/${HERO_ID}`
const PUFF_ID = 81
const IDLE = makeState('idle', [makeFrame(0, 0)])
const DIE = makeState('die', [makeFrame(16, 0), makeFrame(32, 0)])
const PUFF = makeSprite(PUFF_ID, 'Puff', [makeState('burst', [makeFrame(48, 0)]), makeState('smoke', [makeFrame(48, 16)])], { category: 'effect' })

const select = (label: string) => required(document.querySelector<HTMLElement>(`[role="combobox"][aria-label="${label}"]`), label)
async function optionsOf(element: HTMLElement) {
  await act(async () => { element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })) })
  return [...document.querySelectorAll('[role="option"]')].map(({ textContent }) => textContent)
}
const hasButton = (name: string) => document.querySelector(`[role="dialog"] button[aria-label="${name}"]`) !== null

describe('TESS-528: the category of a sprite', () => {
  it('is chosen during the import, and the effect has several named animations', async () => {
    const { api, editor, dialog } = await openImport()
    await dialog.chooseFile(makePng('sheet.png'))
    expect(dialog.states()).toEqual(['idle'])
    await editor.clickButton('Effect')
    expect(dialog.states()).toEqual(['effect'])
    expect(hasButton('Add action')).toBe(false)
    await dialog.clickSheet([0, 0])
    await editor.clickButton('Add state')
    expect([editor.hasText('smoke'), editor.hasText('walk')]).toEqual([true, false])
    await editor.clickButton('smoke')
    await editor.clickButton('Add smoke')
    await dialog.clickSheet([16, 0])
    await save({ editor })

    const [request] = api.requests<TilesetRequest>(CREATE)
    expect(request).toMatchObject({ assetType: 'character', metadata: { category: 'effect', states: [{ name: 'effect', tag: 'custom' }, { name: 'smoke', tag: 'custom' }] } })
    await editor.openMenu('Assets', 'Edit Sprite…')
    await editor.wait(500)
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain('sheetEffect sprite')
  })

  it('can be changed later without losing anything', async () => {
    const swing = { id: 'swing', name: 'Swing', sequences: { down: { steps: [{ id: 'd1', duration: 100, body: null, parts: [] }] } } }
    const { api, editor, dialog } = await openEdit([IDLE, DIE], undefined, { actions: [swing] })
    await editor.clickButton('Effect')
    expect(dialog.states()).toEqual(['idle', 'die'])
    expect(editor.hasText('Swing')).toBe(true)
    expect(dialog.canDeleteState('idle')).toBe(true)
    await save({ editor })
    expect(api.requests<TilesetRequest>(UPDATE)[0].metadata).toMatchObject({ category: 'effect', states: [IDLE, DIE], actions: [swing] })

    await dialog.openEdit('Hero')
    await editor.clickButton('Character')
    await save({ editor })
    expect(api.requests<TilesetRequest>(UPDATE)[1].metadata).not.toHaveProperty('category')
  })

  it('shows why the server does not change the category of a used sprite', async () => {
    const { api, editor, dialog } = await openEdit([IDLE])
    api.when(UPDATE, { status: 409, body: { message: 'Sprite "Hero" is still used by the player.' } })
    await editor.clickButton('Effect')
    await save({ editor })
    expect(dialog.error()).toBe('Failed to save sprite. Sprite "Hero" is still used by the player.')
  })
})

describe('TESS-528: the selectors', () => {
  const open = async () => {
    const app = await renderEditor({
      data: (data) => {
        // The effect is the first one, which is usually the default.
        setHero(data, PUFF, makeSprite(HERO_ID, 'Hero', [IDLE]))
        data.projects[0].playerConfig = null
        data.enemyTypes = [makeEnemyType('7', 'Slime', { spriteId: HERO_ID })]
        data.maps = data.maps.map((map) => (map.id === VILLAGE_ID ? { ...map, npcs: [{ id: 'guard', spriteId: HERO_ID, x: 2, y: 0, facing: 'down' }] } : map))
      },
    })
    stubCanvas()
    return app
  }

  it('of the player offers and preselects only characters', async () => {
    const { editor } = await open()
    await editor.openMenu('Player', 'Configure player…')
    await editor.wait(500)
    expect(select('Player sprite').textContent).toBe('Hero')
    expect(await optionsOf(select('Player sprite'))).toEqual(['Hero'])
  })

  it('of enemies offers and preselects only characters', async () => {
    const { editor } = await open()
    await editor.openMenu('Enemies', 'Configure Enemies…')
    await editor.wait(500)
    await editor.clickButton('New enemy')
    await editor.wait(500)
    expect(select('Enemy sprite').textContent).toBe('Hero')
    expect(await optionsOf(select('Enemy sprite'))).toEqual(['Hero'])
  })

  it('of NPCs offers only characters, in the palette and the inspector', async () => {
    const { editor } = await open()
    await editor.selectTab('NPCs')
    await editor.wait(100)
    expect([editor.hasText('Hero'), editor.hasText('Puff')]).toEqual([true, false])
    await editor.selectTool('Select')
    await editor.click([2, 0])
    expect(await optionsOf(select('NPC sprite'))).toEqual(['Hero'])
  })

  it('of destruction effects offers only effects and their animations', async () => {
    const { dialog, savedSettings } = await openTile({ group: 'Objects', tab: 'Reactions', hasImage: false, sprites: [makeSprite(82, 'Imp', [IDLE]), PUFF] })
    await dialog.toggleOption('Destructible')
    await expect(dialog.chooseIn('Effect', 'Imp')).rejects.toThrow('option "Imp"')
    await dialog.chooseIn('Effect', 'Puff')
    await dialog.chooseIn('Effect state', 'smoke')
    expect(savedSettings('objects', 4)?.contactReactions).toMatchObject({ destructionEffect: { spriteId: PUFF_ID, stateId: 'state-smoke' } })
  })
})
