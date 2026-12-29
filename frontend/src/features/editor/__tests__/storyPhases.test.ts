// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { resolveMap } from '../model/phases'
import type { PlacedNpc } from '../model/types'
import { stubCanvas } from './harness/canvasStub'
import { required } from './harness/elements'
import { type EditorData, FOREST_ID, HERO_ID, PROPS_ID, VILLAGE_ID } from './harness/fixtures'
import { AUTOSAVE_DELAY, renderEditor, tilesOf } from './harness/renderEditor'

const PHASES = [{ id: 'search', name: 'Search' }, { id: 'homecoming', name: 'Homecoming' }]
const SCOUT: PlacedNpc = { id: 'scout', spriteId: HERO_ID, x: 1, y: 0, facing: 'down' }

async function openStory(changeData?: (data: EditorData) => void) {
  stubCanvas()
  const app = await renderEditor({
    data: (data) => {
      data.projects[0].story = { revision: 1, phases: PHASES }
      data.maps[0].npcs = [SCOUT]
      changeData?.(data)
    },
  })
  const { editor, api } = app
  const picker = () => required(document.querySelector<HTMLElement>('[aria-label="Story phase"]'), 'phase picker')
  return {
    ...app,
    phase: () => picker().textContent,
    async selectPhase(name: string) {
      await act(async () => { picker().dispatchEvent(new MouseEvent('mousedown', { bubbles: true })) })
      const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((element) => element.textContent === name)
      await act(async () => { required(option, `phase "${name}"`).click() })
    },
    npcs: () => [...document.querySelectorAll('[data-testid="npc-layer"] [role="img"]')].map((element) => element.getAttribute('aria-label')),
    /** What the server has for a phase. */
    stored: (phaseId: string | null, mapId = VILLAGE_ID) => resolveMap(api.storedMap(mapId), PHASES, phaseId),
    save: () => editor.wait(AUTOSAVE_DELAY + 500),
  }
}

describe('TESS-501: the story phase of the map area', () => {
  it('shows no picker without named phases', async () => {
    await renderEditor()
    expect(document.querySelector('[aria-label="Story phase"]')).toBeNull()
  })

  it('starts in Standard, stays on other maps, and saves nothing by switching', async () => {
    const { api, editor, phase, selectPhase, npcs, save } = await openStory((data) => {
      data.maps[0].phases = [{ phaseId: 'search', objects: none, enemies: none, npcs: { ...none, changed: [{ id: 'scout', fields: { x: 3, y: 2 } }] } }]
    })
    await editor.selectTab('NPCs')
    expect(phase()).toBe('Standard')
    expect(npcs()).toEqual(['Hero at 1, 0'])
    await selectPhase('Homecoming')
    expect(npcs()).toEqual(['Hero at 3, 2'])
    await editor.clickTree('Forest')
    await editor.wait(500)
    expect(phase()).toBe('Homecoming')
    await editor.clickTree('Village')
    await editor.wait(500)
    await selectPhase('Standard')
    await save()
    expect(api.calls.filter(({ method }) => method !== 'GET')).toEqual([])
  })

  it('keeps each edit in its phase while saves are pending and the phase changes quickly', async () => {
    const { api, editor, selectPhase, stored, save } = await openStory()
    api.when(`PUT /api/maps/${VILLAGE_ID}`, { delay: 1500 })
    await editor.selectTab('NPCs')
    await editor.selectTool('Select')
    await selectPhase('Search')
    await editor.drag([1, 0], [2, 0], [3, 2])
    await selectPhase('Homecoming')
    await editor.wait(AUTOSAVE_DELAY + 100)
    await editor.click([3, 2])
    await editor.clickButton('Left')
    await selectPhase('Standard')
    await editor.clickTree('Forest')
    await save()
    await editor.wait(4000)
    expect(stored(null).npcs).toEqual([SCOUT])
    expect(stored('search').npcs).toEqual([{ ...SCOUT, x: 3, y: 2 }])
    expect(stored('homecoming').npcs).toEqual([{ ...SCOUT, x: 3, y: 2, facing: 'left' }])
    expect(api.storedMap(FOREST_ID).phases).toEqual([])
  })

  it('stores a late object type in the phase where the object was placed', async () => {
    const { api, editor, selectPhase, stored, save, store } = await openStory()
    api.when('POST /api/projects/1/object-types', { delay: 1000 })
    await editor.selectTab('Objects')
    await editor.chooseTileset('Props')
    await editor.selectTool('Brush')
    await selectPhase('Search')
    await editor.selectTile(2)
    await editor.click([2, 0])
    await selectPhase('Standard')
    await editor.wait(1200)
    await save()
    const added = stored('search').objects.filter(({ x, y }) => x === 2 && y === 0)
    expect(added).toHaveLength(1)
    expect(stored(null).objects).toHaveLength(2)
    expect(store.getState().editor.selectedObjectId).toBeNull()
  })

  it('tells what is inherited or changed, and takes a change back', async () => {
    const { editor, selectPhase, stored, save } = await openStory()
    await editor.selectTab('NPCs')
    await editor.selectTool('Select')
    await editor.click([1, 0])
    await selectPhase('Search')
    expect(editor.hasText('Inherited from Standard. Changes apply from Search on.')).toBe(true)
    await editor.clickButton('Left')
    expect(document.body.textContent).toContain('Changed in Search: Direction. Everything else is inherited from Standard.')
    await selectPhase('Homecoming')
    expect(editor.hasText('Inherited from Search. Changes apply from Homecoming on.')).toBe(true)
    await selectPhase('Search')
    await editor.clickButton('Revert changes')
    await save()
    expect(stored('search').npcs).toEqual([SCOUT])
    expect(stored('search').phases).toEqual([])
  })

  it('restores what a phase removed, but not into a taken cell', async () => {
    const { editor, selectPhase, npcs, stored, save } = await openStory()
    await editor.selectTab('NPCs')
    await selectPhase('Search')
    await editor.selectTool('Eraser')
    await editor.click([1, 0])
    await editor.selectTool('Brush')
    await editor.clickButton('Hero')
    await editor.click([1, 0])
    expect(editor.isButtonDisabled('Restore Hero at 1, 0')).toBe(true)
    await editor.selectTool('Eraser')
    await editor.click([1, 0])
    expect(npcs()).toEqual([])
    await save()
    expect([stored(null).npcs, stored('search').npcs, stored('homecoming').npcs]).toEqual([[SCOUT], [], []])

    await editor.clickButton('Restore Hero at 1, 0')
    expect(npcs()).toEqual(['Hero at 1, 0'])
    await save()
    expect(stored('homecoming').npcs).toEqual([SCOUT])
  })

  it('paints tiles in all phases and says so', async () => {
    const { editor, selectPhase, stored, save } = await openStory()
    await selectPhase('Search')
    expect(editor.hasText('Tiles are the same in all phases.')).toBe(true)
    await editor.selectTile(2)
    await editor.click([2, 1])
    await save()
    expect(tilesOf(stored(null), 'background')).toContain('2,1:10/2')
    expect(stored(null).phases).toEqual([])
  })

  it('does not erase shared tiles of the object layer in a named phase', async () => {
    const { api, editor, selectPhase, save } = await openStory((data) => {
      data.maps[0].layers.find(({ type }) => type === 'object')!.tiles = [{ x: 2, y: 0, tilesetId: PROPS_ID, tileIndex: 0 }]
    })
    await editor.selectTab('Objects')
    await selectPhase('Search')
    await editor.selectTool('Eraser')
    await editor.drag([2, 0], [3, 1])
    await save()
    const map = api.storedMap(VILLAGE_ID)
    expect(tilesOf(map, 'object')).toHaveLength(1)
    expect(map.objects).toHaveLength(2)
    expect(map.phases[0].objects.removed).toEqual(['crate-1'])
  })

  it('stores only the changed setting of an object', async () => {
    const { api, editor, selectPhase, save } = await openStory()
    await editor.selectTab('Objects')
    await editor.selectTool('Select')
    await selectPhase('Search')
    await editor.click([3, 1])
    await editor.clickText('Passable')
    await save()
    expect(api.storedMap(VILLAGE_ID).phases[0].objects.changed).toEqual([{ id: 'crate-1', fields: { properties: { solidOverride: false } } }])
  })
})

const none = { added: [], changed: [], removed: [] }
