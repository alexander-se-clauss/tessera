// @vitest-environment happy-dom
import { act } from 'react'
import { readPlacementHelp } from './harness/placementHelp'
import { describe, expect, it } from 'vitest'
import { resolveMap } from '../model/phases'
import type { PlacedEnemy, PlacedNpc } from '../model/types'
import { stubCanvas } from './harness/canvasStub'
import { required } from './harness/elements'
import { type EditorData, FOREST_ID, HERO_ID, makeEnemyType, PROPS_ID, VILLAGE_ID } from './harness/fixtures'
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

  it('TESS-504: is above the maps, and stays there with a group open or no map open', async () => {
    const { editor, phase, selectPhase } = await openStory()
    const picker = () => required(document.querySelector('[aria-label="Story phase"]'), 'phase picker')
    const village = required([...document.querySelectorAll('p, span')].find(({ textContent }) => textContent === 'Village'), 'Village')
    expect(picker().compareDocumentPosition(village) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await selectPhase('Search')
    await editor.clickTree('Overworld')
    expect(phase()).toBe('Search')
    await selectPhase('Homecoming')
    await editor.clickTree('Village')
    await editor.wait(500)
    expect(phase()).toBe('Homecoming')
  })

  it.each([
    ['Background', 'Tiles are the same in all phases.'],
    ['Events', 'Events are the same in all phases.'],
    ['NPCs', null],
  ] as const)('TESS-504: tells on the tab %s what is shared', async (tab, text) => {
    const { editor } = await openStory()
    await editor.selectTab(tab)
    const texts = ['Tiles are the same in all phases.', 'Events are the same in all phases.']
    expect(texts.filter((shared) => editor.hasText(shared))).toEqual(text ? [text] : [])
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

describe('TESS-497: NPCs through the story', () => {
  const move = (phaseId: string, x: number, y: number) => ({ phaseId, objects: none, enemies: none, npcs: { ...none, changed: [{ id: 'scout', fields: { x, y } }] } })
  const notice = () => [...document.querySelectorAll('[role="status"]')].map(({ textContent }) => textContent).join('')

  it('keeps the identity and the message of a dragged NPC, and leaves Standard alone', async () => {
    const talking = { ...SCOUT, messageId: 500 }
    const { editor, selectPhase, npcs, stored, save } = await openStory((data) => { data.maps[0].npcs = [talking] })
    await editor.selectTab('NPCs')
    await editor.selectTool('Select')
    await selectPhase('Search')
    await editor.drag([1, 0], [2, 0], [4, 2])
    await selectPhase('Homecoming')
    expect(npcs()).toEqual(['Hero at 4, 2'])
    await selectPhase('Standard')
    expect(npcs()).toEqual(['Hero at 1, 0'])
    await save()
    expect(stored('homecoming').npcs).toEqual([{ ...talking, x: 4, y: 2 }])
    expect(stored(null).npcs).toEqual([talking])
  })

  it.each([['elsewhere', 4, 2], ['in the same cell', 1, 0]])('removes an NPC and places a new one %s', async (_, x, y) => {
    const { editor, selectPhase, stored, save } = await openStory()
    await editor.selectTab('NPCs')
    await selectPhase('Search')
    if (x !== SCOUT.x) {
      await editor.selectTool('Eraser')
      await editor.click([1, 0])
    }
    await editor.clickButton('Hero')
    await editor.click([x, y])
    await save()
    expect(stored(null).npcs).toEqual([SCOUT])
    const [edits] = stored(null).phases
    expect(edits.npcs).toMatchObject({ changed: [], removed: ['scout'], added: [{ x, y }] })
    expect(edits.npcs.added[0].id).not.toBe('scout')
    expect(stored('homecoming').npcs).toEqual(edits.npcs.added)
  })

  it('does not place an NPC where a later phase has one, and names the phase and the cell', async () => {
    const { api, editor, selectPhase, npcs, save } = await openStory((data) => { data.maps[0].phases = [move('search', 3, 2)] })
    await editor.selectTab('NPCs')
    await editor.clickButton('Hero')
    await editor.click([3, 2])
    expect(notice()).toContain('In Search, there would be more than one NPC at 3, 2.')
    expect(editor.hasButton('Remove anyway')).toBe(false)
    expect(npcs()).toEqual(['Hero at 1, 0'])
    await selectPhase('Search')
    expect(notice()).not.toContain('more than one')
    await save()
    expect(api.saves(VILLAGE_ID)).toEqual([])
  })

  it('asks before it removes an NPC that later phases change', async () => {
    const { api, editor, npcs, stored, save } = await openStory((data) => { data.maps[0].phases = [move('search', 3, 2), move('homecoming', 4, 2)] })
    await editor.selectTab('NPCs')
    await editor.selectTool('Eraser')
    await editor.click([1, 0])
    expect(notice()).toContain('This NPC is changed later, in Search, Homecoming. Removing it here also drops those changes.')
    await editor.clickButton('Keep')
    await save()
    expect(api.saves(VILLAGE_ID)).toEqual([])
    expect(npcs()).toEqual(['Hero at 1, 0'])

    await editor.click([1, 0])
    await editor.clickButton('Remove anyway')
    await save()
    expect(stored(null)).toMatchObject({ npcs: [], phases: [] })
  })

  it('replaces an NPC together with its later changes', async () => {
    const { editor, stored, save } = await openStory((data) => { data.maps[0].phases = [move('search', 3, 2)] })
    await editor.selectTab('NPCs')
    await editor.clickButton('Hero')
    await editor.click([1, 0])
    expect(stored(null).npcs).toEqual([SCOUT])
    await editor.clickButton('Remove anyway')
    await save()
    expect(stored('search').npcs).toEqual([{ ...SCOUT, id: expect.any(String) }])
    expect(stored('search').npcs[0].id).not.toBe('scout')
    expect(stored(null).phases).toEqual([])
  })
})

describe('TESS-502: enemies and objects through the story', () => {
  const PATROL: PlacedEnemy = { id: 'patrol', enemyTypeId: '7', x: 1, y: 1, facing: 'left', returns: 'on_respawn', triggerId: 'gate' }
  const withEnemies = (data: EditorData) => {
    data.maps[0].npcs = []
    data.maps[0].enemies = [PATROL]
    data.enemyTypes = [makeEnemyType('7', 'Knight'), makeEnemyType('8', 'Dragon')]
  }

  it('relocates a patrol and adds a boss, which later phases inherit and change', async () => {
    const { editor, selectPhase, stored, save } = await openStory(withEnemies)
    await editor.selectTab('Enemies')
    await selectPhase('Search')
    await editor.selectTool('Select')
    await editor.drag([1, 1], [2, 1], [3, 2])
    await editor.clickButton('Dragon')
    await editor.click([4, 0])
    await selectPhase('Homecoming')
    await editor.selectTool('Select')
    await editor.click([4, 0])
    await editor.clickButton('Up')
    await save()

    expect(stored(null).enemies).toEqual([PATROL])
    const moved = { ...PATROL, x: 3, y: 2 }
    const boss = { id: expect.any(String) as string, enemyTypeId: '8', x: 4, y: 0, facing: 'down', returns: 'on_room_exit' }
    expect(stored('search').enemies).toEqual([moved, boss])
    expect(stored('homecoming').enemies).toEqual([moved, { ...boss, facing: 'up' }])
  })

  it('keeps later edits when Standard changes something else', async () => {
    const { editor, selectPhase, stored, save } = await openStory(withEnemies)
    await editor.selectTab('Enemies')
    await editor.selectTool('Select')
    await selectPhase('Search')
    await editor.drag([1, 1], [3, 2])
    await selectPhase('Standard')
    await editor.click([1, 1])
    await editor.clickButton('Down')
    await save()
    expect(stored('homecoming').enemies).toEqual([{ ...PATROL, x: 3, y: 2, facing: 'down' }])
  })

  it('keeps a removed barricade away in later phases, and brings it back', async () => {
    const { editor, selectPhase, stored, save } = await openStory()
    const ids = (phaseId: string | null) => stored(phaseId).objects.map(({ id }) => id)
    await editor.selectTab('Objects')
    await selectPhase('Search')
    await editor.rightClick([3, 1])
    await save()
    expect([ids(null), ids('search'), ids('homecoming')]).toEqual([['crate-1', 'table-1'], ['table-1'], ['table-1']])
    await editor.clickButton('Restore Crate at 3, 1')
    await save()
    expect(ids('homecoming')).toEqual(['crate-1', 'table-1'])
    expect(stored(null).phases).toEqual([])
  })

  it('moves an object with its settings, and keeps a setting of a later phase', async () => {
    const properties = { objectTypeId: '100', solidOverride: true, emitter: { triggerId: 'gate', condition: 'on_touched' as const } }
    const { api, editor, selectPhase, stored, save } = await openStory((data) => { data.maps[0].objects[0].properties = properties })
    await editor.selectTab('Objects')
    await editor.selectTool('Select')
    await selectPhase('Homecoming')
    await editor.click([3, 1])
    await editor.clickText('Passable')
    await selectPhase('Search')
    await editor.drag([3, 1], [4, 2])
    await save()
    expect(stored(null).objects[0]).toMatchObject({ x: 3, y: 1, properties })
    expect(stored('search').objects[0]).toEqual({ id: 'crate-1', objectTypeId: '100', x: 4, y: 2, properties })
    expect(stored('homecoming').objects[0]).toEqual({ id: 'crate-1', objectTypeId: '100', x: 4, y: 2, properties: { ...properties, solidOverride: false } })
    expect(api.storedMap(VILLAGE_ID).phases).toHaveLength(2)
  })

  it('asks before it erases several objects of which a later phase changes one', async () => {
    const { api, editor, selectPhase, stored, save } = await openStory()
    await editor.selectTab('Objects')
    await editor.selectTool('Select')
    await selectPhase('Search')
    await editor.drag([3, 1], [4, 2])
    await save()
    const saves = api.saves(VILLAGE_ID).length
    await selectPhase('Standard')
    await editor.selectTool('Eraser')
    await editor.drag([0, 0], [4, 3])
    expect(document.body.textContent).toContain('This object is changed later, in Search.')
    await save()
    expect(api.saves(VILLAGE_ID)).toHaveLength(saves)
    await editor.clickButton('Remove anyway')
    await save()
    expect(stored('homecoming')).toMatchObject({ objects: [], phases: [] })
  })
})

const none = { added: [], changed: [], removed: [] }

describe('TESS-495: events that advance the story', () => {
  const openEvents = async (changeData?: (data: EditorData) => void) => {
    const app = await openStory((data) => {
      data.events = []
      changeData?.(data)
    })
    await app.editor.selectTab('Events')
    const chooseSource = async (name: string) => {
      const select = required([...document.querySelectorAll('.MuiFormControl-root')].find((control) => control.textContent?.startsWith('From phase'))?.querySelector('[role="combobox"]'), 'source')
      await act(async () => { select.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })) })
      const options = [...document.querySelectorAll<HTMLElement>('[role="option"]')]
      const names = options.map((option) => option.textContent)
      await act(async () => { required(options.find((option) => option.textContent === name), `source "${name}"`).click() })
      return names
    }
    return { ...app, chooseSource }
  }

  it('starts with the chosen phase, shows the next one and saves another source', async () => {
    const { editor, api, selectPhase, chooseSource } = await openEvents()
    await selectPhase('Search')
    await editor.clickButton('Story')
    await editor.click([1, 1])
    await editor.wait(100)
    expect(api.data.events).toMatchObject([{ name: 'Advance Story', type: 'advance_story', x: 1, y: 1, properties: { activation: 'on_enter', fromPhase: 'search' } }])
    expect(await readPlacementHelp('advancing the story')).toBe('Goes on to “Homecoming”. Does nothing in any other phase.')

    // The last phase cannot be a source.
    expect(await chooseSource('Standard')).toEqual(['Standard', 'Search'])
    expect(await readPlacementHelp('advancing the story')).toBe('Goes on to “Search”. Does nothing in any other phase.')
    await editor.wait(1000)
    expect(api.data.events[0].properties).toEqual({ activation: 'on_enter', fromPhase: 'standard' })
  })

  it('uses the last possible source if nothing follows the chosen phase', async () => {
    const { editor, api, selectPhase } = await openEvents()
    await selectPhase('Homecoming')
    await editor.clickButton('Story')
    await editor.click([1, 1])
    await editor.wait(100)
    expect(api.data.events[0].properties.fromPhase).toBe('search')
  })
})
