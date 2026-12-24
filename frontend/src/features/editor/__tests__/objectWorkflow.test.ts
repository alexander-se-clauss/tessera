// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { currentStateDef, resolveObjectTypes } from '../model/objectSolidity'
import { createEngine } from '../preview/engine/__tests__/harness/createEngine'
import { makeTileGroup, VILLAGE_ID } from './harness/fixtures'
import { AUTOSAVE_DELAY } from './harness/renderEditor'
import { setupTilesets } from './harness/tilesetDialog'

const DUNGEON = 7

/** "Outdoor" has the tiles "switch" and "door" in one object group. */
async function setup() {
  const app = await setupTilesets({ outdoor: { type: 'object' }, outdoorGroups: [makeTileGroup('objects', 'Objects', 'object', 2, 1, ['2,0', '3,0'])] })
  const { api, dialog, editor } = app

  /** The switch next to the title of a section in the inspector. */
  const toggleSection = async (title: string) => {
    const caption = [...document.querySelectorAll('p')].find((element) => element.textContent === title)
    await act(async () => { caption!.parentElement!.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click() })
  }

  return {
    ...app,
    toggleSection,
    async defineStates(column: number, define: () => Promise<void>) {
      await dialog.openEdit('Outdoor')
      await dialog.selectTile([column, 0])
      await dialog.openTab('States')
      await dialog.toggleStateful()
      await define()
      await dialog.close()
    },
    async place(tile: number, point: readonly [number, number]) {
      await editor.selectTab('Objects')
      await editor.chooseTileset('Outdoor')
      await editor.selectTile(tile)
      await editor.click(point)
      await editor.wait(100)
    },
    /** Starts the engine with the saved map. The player stands in the upper left corner. */
    async play() {
      await editor.wait(AUTOSAVE_DELAY + 500)
      const map = structuredClone(api.storedMap(VILLAGE_ID))
      const [first, second] = map.objects.slice(-2).map(({ id }) => id)
      const objectTypes = resolveObjectTypes(api.data.objectTypes, api.data.tilesets)
      // The engine is cleaned up first and resets all globals, but the editor still needs this one.
      onTestFinished(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true) })
      const game = createEngine({ map: { ...map, mapGroupId: DUNGEON }, objectTypes })
      const stateOf = (id: string) => {
        const object = game.find(id)
        return currentStateDef(object, objectTypes.find((candidate) => candidate.id === object.objectTypeId))?.name
      }
      return { ...game, first: () => stateOf(first), second: () => stateOf(second) }
    },
  }
}

// Each test goes through the whole editor, which takes more than the default 5 s on a slow machine.
describe('TESS-261: from the tileset to the preview', { timeout: 30_000 }, () => {
  it('a switch opens a door through all of its states', async () => {
    const { defineStates, dialog, place, play, toggleSection } = await setup()
    await defineStates(0, async () => {
      await dialog.typeInState(1, 'name', 'Normal')
      await dialog.chooseStateCollision(1, 'Passable')
      await dialog.addState()
      await dialog.typeInState(2, 'name', 'Activated')
      await dialog.chooseStateCollision(2, 'Passable')
      await dialog.pickStateSprite(2)
      await dialog.selectTile([1, 0])
      await dialog.addTransition()
      await dialog.choose('Condition', 'On Touched')
    })
    await defineStates(1, async () => {
      await dialog.typeInState(1, 'name', 'Closed')
      await dialog.addState()
      await dialog.typeInState(2, 'name', 'Half open')
      await dialog.pickStateSprite(2)
      await dialog.selectTile([0, 0])
      await dialog.addState()
      await dialog.typeInState(3, 'name', 'Open')
      await dialog.toggleAbsent(3)
      await dialog.addTransition()
      await dialog.choose('Condition', 'On Trigger')
      await dialog.addTransition()
      await dialog.choose('From', 'Half open', 1)
      await dialog.choose('To', 'Open', 1)
      await dialog.choose('Condition', 'On Trigger', 1)
    })
    await place(0, [1, 0])
    await toggleSection('Sends trigger')
    await place(1, [3, 0])
    await toggleSection('Listens to trigger')

    const { advance, first, player, press, second } = await play()
    expect([first(), second()]).toEqual(['Normal', 'Closed'])
    press('d')
    const seen = new Set<string | undefined>()
    for (let step = 0; step < 200; step += 1) {
      advance(0.02)
      seen.add(second())
    }
    expect(first()).toBe('Activated')
    expect([...seen]).toEqual(['Closed', 'Half open', 'Open'])
    expect(player.tileX).toBe(4)
  })

  it('a door opens with a small key, which is used up', async () => {
    const { defineStates, dialog, place, play } = await setup()
    await defineStates(1, async () => {
      await dialog.typeInState(1, 'name', 'Closed')
      await dialog.addState()
      await dialog.typeInState(2, 'name', 'Open')
      await dialog.toggleAbsent(2)
      await dialog.addTransition()
      await dialog.choose('Condition', 'On Touched')
      await dialog.choose('Required item', 'Small key')
    })
    await place(0, [4, 2])
    await place(1, [2, 0])

    const { advance, player, press, release, second, state } = await play()
    press('d')
    advance(1)
    release('d')
    expect([second(), player.tileX]).toEqual(['Closed', 1])

    state.addSmallKey(DUNGEON)
    // Touching the door again needs a step away from it.
    for (const [key, seconds] of [['a', 0.1], ['d', 4]] as const) {
      press(key)
      advance(seconds)
      release(key)
    }
    expect([second(), player.tileX]).toEqual(['Open', 4])
    expect(state.inventory.smallKeys[DUNGEON]).toBe(0)
  })

  it('TESS-276: the inspector opens the states of the tile', async () => {
    const { defineStates, dialog, editor, place } = await setup()
    await defineStates(1, async () => { await dialog.typeInState(1, 'name', 'Closed') })
    await place(1, [1, 0])
    await editor.clickButton('Edit states in the tileset')
    await editor.wait(500)
    expect(editor.openDialogs()).toEqual(['Edit tileset'])
    expect([dialog.selectedTileset(), dialog.selectedGroup(), dialog.selectedTab()]).toEqual(['Outdoor', 'Objects', 'States'])
    expect(dialog.states()).toEqual(['Closed 3,0 Solid'])

    await dialog.typeInState(1, 'name', 'Locked')
    await dialog.close()
    expect(editor.hasText('Locked')).toBe(true)
    await dialog.openEdit('Outdoor')
    expect(dialog.hasText('Select a tile in the layout preview to edit its properties.')).toBe(true)
  })
})
