// @vitest-environment happy-dom
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { editorApi } from '../api/editorApi'
import type { EntryPoint, GameMap } from '../model/types'
import { type EditorData, FOREST_ID, makeEvent, VILLAGE_ID } from './harness/fixtures'
import { renderEditor } from './harness/renderEditor'

type Launch = { map: GameMap; spawnPoint: Omit<EntryPoint, 'mapId'>; onClose: () => void }
const launches: Launch[] = []
vi.mock('../preview/components/GameOverlay', () => ({
  GameOverlay: (launch: Launch) => {
    launches.push(launch)
    return null
  },
}))

const SAVE = 'PUT /api/projects/1/entry-point'
const alert = () => document.querySelector('[role="alert"]')?.textContent ?? null

beforeEach(() => { launches.length = 0 })

async function openEvents(data?: (data: EditorData) => void) {
  const app = await renderEditor({ data })
  await app.editor.selectTab('Events')
  return {
    ...app,
    stored: () => app.api.data.projects[0].entryPoint,
    direction: () => document.querySelector('[role="group"][aria-label="Direction"] [aria-pressed="true"]')?.getAttribute('aria-label'),
    async place(x: number, y: number) {
      await app.editor.clickButton('Game Start')
      await app.editor.click([x, y])
      await app.editor.wait(500)
    },
    async reload() {
      await act(async () => { app.store.dispatch(editorApi.util.resetApiState()) })
      await app.editor.wait(1000)
    },
    /** Starts and stops the preview. Returns where the player starts. */
    async play() {
      await app.editor.clickButton('Play')
      await app.editor.wait(500)
      const { map, spawnPoint, onClose } = launches.at(-1)!
      await act(async () => onClose())
      return { mapId: map.id, ...spawnPoint }
    },
  }
}

describe('TESS-426: Game Start', () => {
  it('moves within a map and to another one, and keeps its direction', async () => {
    const { api, direction, editor, place, reload, stored } = await openEvents()
    expect(editor.cellText([1, 1])).toBe('S')
    await editor.clickButton('Left')
    await place(3, 2)
    expect([editor.cellText([1, 1]), editor.cellText([3, 2])]).toEqual(['', 'S'])
    expect(stored()).toEqual({ mapId: VILLAGE_ID, x: 3, y: 2, facing: 'left' })

    await editor.clickText('Forest')
    await editor.wait(500)
    await place(0, 1)
    expect(editor.cellText([0, 1])).toBe('S')
    expect(stored()).toEqual({ mapId: FOREST_ID, x: 0, y: 1, facing: 'left' })

    await reload()
    expect([editor.cellText([0, 1]), editor.hasText('Forest · col 0, row 1'), direction()]).toEqual(['S', true, 'Left'])
    await editor.clickText('Village')
    await editor.wait(500)
    expect(editor.cellText([3, 2])).toBe('')
    expect(api.data.events).toHaveLength(1)
  })

  it('of an older project looks down until a direction is chosen', async () => {
    const { direction, editor, play, stored } = await openEvents()
    expect(direction()).toBe('Down')
    expect(await play()).toEqual({ mapId: VILLAGE_ID, x: 1, y: 1, facing: undefined })
    expect(stored()).toEqual({ mapId: VILLAGE_ID, x: 1, y: 1 })
    await editor.clickButton('Up')
    await editor.wait(500)
    expect(stored()).toEqual({ mapId: VILLAGE_ID, x: 1, y: 1, facing: 'up' })
  })

  it('can be removed and placed again', async () => {
    const { editor, place, stored } = await openEvents()
    await editor.clickButton('Remove Game Start')
    await editor.wait(500)
    expect([stored(), editor.cellText([1, 1])]).toEqual([null, ''])
    expect(editor.hasText('Choose Game Start and click the tile where the player starts.')).toBe(true)
    await place(2, 0)
    expect(stored()).toEqual({ mapId: VILLAGE_ID, x: 2, y: 0, facing: 'down' })
  })

  it('stays when an event in its cell is erased', async () => {
    const { api, editor, place, stored } = await openEvents()
    await place(2, 2)
    await editor.selectTool('Eraser')
    await editor.click([2, 2])
    await editor.wait(100)
    expect([api.data.events, stored()]).toEqual([[], { mapId: VILLAGE_ID, x: 2, y: 2, facing: 'down' }])
  })

  it('is where the game starts, except while there is a test position', async () => {
    const start = { mapId: VILLAGE_ID, x: 3, y: 2, facing: 'right' as const }
    const { editor, play, stored } = await openEvents((data) => { data.projects[0].entryPoint = start })
    expect(await play()).toEqual(start)

    await editor.rightClick([0, 1])
    await editor.clickMenuItem('Test from here')
    expect([editor.cellText([3, 2]), editor.cellText([0, 1])]).toEqual(['S', 'T'])
    expect(stored()).toEqual(start)
    expect(await play()).toEqual({ mapId: VILLAGE_ID, x: 0, y: 1, facing: undefined })

    await editor.rightClick([0, 1])
    await editor.clickMenuItem('Clear test position')
    expect(await play()).toEqual(start)
  })

  it('keeps its direction when Project Properties change the cell', async () => {
    const { editor, stored } = await openEvents((data) => { data.projects[0].entryPoint = { mapId: VILLAGE_ID, x: 1, y: 1, facing: 'up' } })
    await editor.openMenu('Project', 'Project Properties…')
    await editor.typeInto('X', '4')
    await editor.clickButton('Save')
    await editor.wait(500)
    expect(stored()).toEqual({ mapId: VILLAGE_ID, x: 4, y: 1, facing: 'up' })
  })

  it('stays where it was placed when saving fails, and is saved again', async () => {
    const { api, editor, place, stored } = await openEvents()
    api.when(SAVE, { status: 500 })
    await place(3, 2)
    expect(editor.cellText([3, 2])).toBe('S')
    expect(alert()).toContain('Changes to event "Game Start" are not saved')
    api.when(SAVE, {})
    await editor.wait(3000)
    expect([alert(), stored()]).toEqual([null, { mapId: VILLAGE_ID, x: 3, y: 2, facing: 'down' }])
  })

  it('does not overwrite Project Properties with an older failed change', async () => {
    const { api, editor, place, stored } = await openEvents()
    api.when(SAVE, { status: 400 })
    await place(3, 2)
    api.when(SAVE, {})
    await editor.openMenu('Project', 'Project Properties…')
    await editor.typeInto('X', '4')
    await editor.clickButton('Save')
    await editor.wait(500)
    expect([alert(), stored(), editor.cellText([4, 2])]).toEqual([null, { mapId: VILLAGE_ID, x: 4, y: 2, facing: 'down' }, 'S'])
  })
})

describe('TESS-435: Play while another map than the one with Game Start is open', () => {
  const start = { mapId: VILLAGE_ID, x: 3, y: 2, facing: 'left' as const }

  /** The forest is open. Its only event is a warp. */
  async function openForest(changeData?: (data: EditorData) => void) {
    const app = await openEvents((data) => {
      data.projects[0].entryPoint = start
      data.events = [makeEvent(501, 2, 2, { mapId: FOREST_ID, properties: { destination: { mapId: VILLAGE_ID, x: 0, y: 1 } } })]
      changeData?.(data)
    })
    const reopenForest = async () => {
      await app.editor.clickText('Forest')
      await app.editor.wait(500)
    }
    await reopenForest()
    return { ...app, reopenForest }
  }

  it('starts at Game Start without a test position, and again after one was cleared', async () => {
    const { editor, play, reopenForest } = await openForest()
    expect(await play()).toEqual(start)

    await reopenForest()
    await editor.rightClick([4, 1])
    await editor.clickMenuItem('Test from here')
    expect(await play()).toEqual({ mapId: FOREST_ID, x: 4, y: 1, facing: undefined })

    await editor.rightClick([4, 1])
    await editor.clickMenuItem('Clear test position')
    expect(await play()).toEqual(start)
  })

  it('ignores a test position that was cleared elsewhere', async () => {
    const { api, editor, play, reopenForest } = await openForest()
    await editor.rightClick([4, 1])
    await editor.clickMenuItem('Test from here')
    await editor.wait(500)
    await editor.clickText('Village')
    await editor.wait(500)
    api.changeMapElsewhere(FOREST_ID, { spawnPoint: null })
    // Until then, the loaded map is still in the cache.
    await editor.wait(61_000)
    await reopenForest()
    expect(editor.cellText([4, 1])).toBe('')
    expect(await play()).toEqual(start)
  })

  it('ignores a test position that was discarded in a conflict', async () => {
    const { api, editor, play } = await openForest()
    api.changeMapElsewhere(FOREST_ID, { name: 'Woods' })
    await editor.rightClick([4, 1])
    await editor.clickMenuItem('Test from here')
    await editor.wait(500)
    await editor.clickButton('Resolve')
    await editor.clickButton('Discard my changes')
    await editor.wait(2000)
    expect(editor.cellText([4, 1])).toBe('')
    expect(await play()).toEqual(start)
  })

  it('ignores the test position of the map with Game Start', async () => {
    const { play } = await openForest((data) => { data.maps[0].spawnPoint = { x: 0, y: 1 } })
    expect(await play()).toEqual(start)
  })

  it('still starts at Game Start after the missing player was configured', async () => {
    const { editor } = await openForest((data) => {
      data.maps[0].spawnPoint = { x: 0, y: 1 }
      data.projects[0].playerConfig = null
    })
    await editor.clickButton('Play')
    await editor.wait(500)
    await editor.clickButton('Save and Play')
    await editor.wait(500)
    const { map, spawnPoint } = launches.at(-1)!
    expect({ mapId: map.id, ...spawnPoint }).toEqual(start)
  })

  it('ignores an invalid test position of the map with Game Start', async () => {
    const { play } = await openForest((data) => { data.maps[0].spawnPoint = { x: 4, y: 3 } })
    expect(await play()).toEqual(start)
  })
})
