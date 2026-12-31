// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import type { GameMap, PlacedNpc } from '../model/types'
import { stubCanvas } from './harness/canvasStub'
import { required } from './harness/elements'
import { type EditorData, HERO_ID, VILLAGE_ID } from './harness/fixtures'
import { AUTOSAVE_DELAY, renderEditor, tilesOf } from './harness/renderEditor'
import { makeFrame, makeSprite, makeState, setHero } from './harness/spriteDialog'

const ELDER_ID = 31
const GUARD: PlacedNpc = { id: 'guard', spriteId: HERO_ID, x: 2, y: 0, facing: 'left' }
const TWIN: PlacedNpc = { id: 'twin', spriteId: HERO_ID, x: 4, y: 0, facing: 'down' }

const withSprites = (data: EditorData) => setHero(
  data,
  makeSprite(HERO_ID, 'Hero', [makeState('idle_down', [makeFrame(0, 0)]), makeState('idle_left', [makeFrame(16, 0)])]),
  makeSprite(ELDER_ID, 'Elder', [makeState('idle', [makeFrame(32, 0)])]),
)
const withNpcs = (data: EditorData) => {
  withSprites(data)
  data.maps = data.maps.map((map) => (map.id === VILLAGE_ID ? { ...map, npcs: [GUARD, TWIN] } : map))
}

async function openTab(data?: (data: EditorData) => void) {
  const app = await renderEditor({ data })
  const { drawnOn } = stubCanvas()
  const { editor } = app
  await editor.selectTab('NPCs')
  await editor.wait(100)
  const layer = () => required(document.querySelector<HTMLElement>('[data-testid="npc-layer"]'), 'NPC layer')
  const images = () => [...layer().querySelectorAll<HTMLElement>('[role="img"]')]
  return {
    ...app,
    layer,
    shown: () => images().map((element) => element.getAttribute('aria-label')),
    sourceX: (index: number) => drawnOn(images()[index].querySelector('canvas')!).at(-1)?.source[0],
    stored: (): GameMap => app.api.storedMap(VILLAGE_ID),
    enter: (label: string, value: string) => act(async () => {
      const input = required(document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`), label)
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }),
    save: () => editor.wait(AUTOSAVE_DELAY + 500),
  }
}

describe('TESS-451: placing NPCs', () => {
  it('stores a placed NPC when the map is left, and shows it after loading', async () => {
    const { editor, shown, stored } = await openTab(withSprites)
    await editor.clickButton('Elder')
    await editor.click([2, 1])
    await editor.clickButton('Left')

    await editor.clickTree('Forest')
    await editor.wait(500)
    expect(stored().npcs).toEqual([{ id: expect.any(String), spriteId: ELDER_ID, x: 2, y: 1, facing: 'left' }])
    expect(shown()).toEqual([])

    await editor.clickTree('Village')
    await editor.wait(500)
    expect(shown()).toEqual(['Elder at 2, 1'])
  })

  it('turns one of two NPCs with the same sprite', async () => {
    const { editor, stored, save, sourceX } = await openTab(withNpcs)
    await editor.selectTool('Select')
    await editor.click([4, 0])
    await editor.clickButton('Left')
    await editor.wait(100)
    expect(sourceX(1)).toBe(16)
    await editor.click([2, 0])
    await editor.clickButton('Down')
    await save()
    expect([sourceX(0), sourceX(1)]).toEqual([0, 16])
    expect(stored().npcs).toEqual([{ ...GUARD, facing: 'down' }, { ...TWIN, facing: 'left' }])
  })

  it('moves and deletes one NPC without touching the rest of the map', async () => {
    const { editor, shown, stored, enter, save } = await openTab(withNpcs)
    const before = stored()
    await editor.selectTool('Select')
    await editor.drag([2, 0], [3, 0], [3, 2])
    await enter('Column', '1')
    await save()
    expect(stored().npcs).toEqual([{ ...GUARD, x: 1, y: 2 }, TWIN])

    await editor.rightClick([1, 2])
    await save()
    expect(shown()).toEqual(['Hero at 4, 0'])
    expect(stored().npcs).toEqual([TWIN])
    expect(stored().objects).toEqual(before.objects)
    expect(stored().enemies).toEqual(before.enemies)
    expect(tilesOf(stored(), 'background')).toEqual(tilesOf(before, 'background'))
  })

  it('changes the sprite of one NPC', async () => {
    const { editor, shown, stored, save } = await openTab(withNpcs)
    await editor.selectTool('Select')
    await editor.click([2, 0])
    const select = required(document.querySelector('[role="combobox"][aria-label="NPC sprite"], #npc-sprite'), 'sprite selector')
    await act(async () => { select.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })) })
    const option = required([...document.querySelectorAll<HTMLElement>('[role="option"]')].find(({ textContent }) => textContent === 'Elder'), 'option')
    await act(async () => { option.click() })
    await save()
    expect(shown()).toEqual(['Elder at 2, 0', 'Hero at 4, 0'])
    expect(stored().npcs).toEqual([{ ...GUARD, spriteId: ELDER_ID }, TWIN])
  })

  it('dims the NPCs on other tabs', async () => {
    const { editor, layer } = await openTab(withNpcs)
    expect(layer().style.opacity).toBe('1')
    await editor.selectTab('Background')
    expect(layer().style.opacity).toBe('0.62')
    await editor.selectTab('Events')
    expect(layer().style.opacity).toBe('0.28')
  })

  it('leads to the import while the project has no sprite', async () => {
    const { editor } = await openTab((data) => { data.tilesets = data.tilesets.filter(({ assetType }) => assetType !== 'character') })
    expect(editor.hasText('An NPC needs a character sprite. This project has none yet.')).toBe(true)
    await editor.clickButton('Import sprite')
    await editor.wait(500)
    expect(editor.openDialogs()).toHaveLength(1)
  })
})
