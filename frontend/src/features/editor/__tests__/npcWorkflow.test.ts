// @vitest-environment happy-dom
import { act } from 'react'
import { expect, it, onTestFinished, vi } from 'vitest'
import { editorApi } from '../api/editorApi'
import { tilesetToSpriteDefinition } from '../model/sprite'
import type { GameMap } from '../model/types'
import { createEngine, TILE } from '../preview/engine/__tests__/harness/createEngine'
import { stubCanvas } from './harness/canvasStub'
import { required } from './harness/elements'
import { HERO_ID, VILLAGE_ID } from './harness/fixtures'
import { AUTOSAVE_DELAY, renderEditor } from './harness/renderEditor'
import { makeFrame, makeSprite, makeState, setHero } from './harness/spriteDialog'

const LEFT_FRAME = 16

async function openNpcs() {
  const app = await renderEditor({
    data: (data) => setHero(data, makeSprite(HERO_ID, 'Villager', [makeState('idle_down', [makeFrame(0, 0)]), makeState('idle_left', [makeFrame(LEFT_FRAME, 0)])])),
  })
  stubCanvas()
  const { api, editor, store } = app
  await editor.selectTab('NPCs')
  await editor.wait(100)
  return {
    editor,
    /** Saves the map, forgets everything that was loaded and loads it again. */
    async reload(): Promise<GameMap> {
      await editor.wait(AUTOSAVE_DELAY + 500)
      await act(async () => { store.dispatch(editorApi.util.resetApiState()) })
      await editor.wait(1000)
      return structuredClone(api.storedMap(VILLAGE_ID))
    },
    shown: () => [...document.querySelectorAll('[data-testid="npc-layer"] [role="img"]')].map((element) => element.getAttribute('aria-label')),
    direction: () => document.querySelector('[role="group"][aria-label="Direction"] [aria-pressed="true"]')?.getAttribute('aria-label'),
    /** Starts the game with a saved map on open ground. */
    play(map: GameMap, spawn: { x: number; y: number }) {
      // The engine is cleaned up first and resets all globals, but the editor still needs this one.
      onTestFinished(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true) })
      const sprite = tilesetToSpriteDefinition(required(api.data.tilesets.find(({ id }) => id === HERO_ID), 'sprite'))
      const image = { name: 'npc' } as unknown as HTMLCanvasElement
      const game = createEngine({ map: { ...map, objects: [] }, spawn, npcSprites: new Map([[HERO_ID, { sprite, image }]]) })
      return {
        /** The drawn NPCs as cell and frame. */
        npcs: () => {
          const frames = game.engine['npcsOn'](game.engine['map']).map((figure) => figure['pose'].frame.pixelX)
          return game.drawn().filter(({ name }) => name === 'npc').map(({ x, y }, index) => [x / TILE, y / TILE, frames[index]])
        },
        walk: (key: string, tiles: number) => {
          game.press(key)
          game.advance(tiles / 4)
          game.release(key)
          return [Math.round(game.player.pixelX / TILE), Math.round(game.player.pixelY / TILE)]
        },
      }
    },
  }
}

// Goes through the whole editor, which takes more than the default 5 s on a slow machine.
it('TESS-453: two NPCs of one sprite, from placing to playing and erasing', { timeout: 30_000 }, async () => {
  const { direction, editor, play, reload, shown } = await openNpcs()
  await editor.clickButton('Villager')
  await editor.click([0, 1])
  await editor.click([2, 1])
  await editor.clickButton('Left')
  await editor.selectTool('Select')
  await editor.drag([2, 1], [2, 2])

  const both = await reload()
  expect(shown()).toEqual(['Villager at 0, 1', 'Villager at 2, 2'])
  await editor.click([2, 2])
  expect(direction()).toBe('Left')
  await editor.click([0, 1])
  expect(direction()).toBe('Down')

  await editor.rightClick([2, 2])
  const survivor = await reload()
  expect(shown()).toEqual(['Villager at 0, 1'])
  expect(survivor.npcs).toEqual([both.npcs[0]])

  const first = play(both, { x: 0, y: 2 })
  expect(first.npcs()).toEqual([[0, 1, 0], [2, 2, LEFT_FRAME]])
  expect(first.walk('d', 6)).toEqual([1, 2])
  expect(first.walk('w', 1)).toEqual([1, 1])
  expect(first.walk('d', 2)).toEqual([3, 1])
  expect(first.walk('s', 1)).toEqual([3, 2])

  const second = play(survivor, { x: 0, y: 2 })
  expect(second.npcs()).toEqual([[0, 1, 0]])
  expect(second.walk('d', 3)).toEqual([3, 2])
})
