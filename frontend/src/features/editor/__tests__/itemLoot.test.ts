// @vitest-environment happy-dom
import { act } from 'react'
import { expect, it, onTestFinished, vi } from 'vitest'
import { emptyEquipment, emptyLoadout } from '../model/equipment'
import { resolveObjectTypes } from '../model/objectSolidity'
import { createEngine } from '../preview/engine/__tests__/harness/createEngine'
import { LABELS } from './harness/elements'
import { makeTileGroup, PROPS_ID, VILLAGE_ID } from './harness/fixtures'
import { openPlayer } from './harness/playerDialog'
import { AUTOSAVE_DELAY } from './harness/renderEditor'

const CRATE = [3, 1] as const
const CHEST = {
  isStateful: true,
  stateDefs: [
    { id: 'closed', name: 'Closed', collision: 'solid', sprite: { tileIndex: 0 } },
    { id: 'open', name: 'Open', collision: 'solid', sprite: { tileIndex: 0 } },
  ],
  stateTransitions: [{ id: 'opens', fromStateId: 'closed', toStateId: 'open' }],
}

// Goes through the whole editor, which takes more than the default 5 s on a slow machine.
it('TESS-422: an item from Configure Player that is chosen as loot is in the inventory after the chest was opened', { timeout: 30_000 }, async () => {
  const { api, editor, enter, save, show } = await openPlayer({
    equipment: emptyEquipment, loadout: emptyLoadout,
    changeData: ({ tilesets }) => {
      tilesets.find(({ id }) => id === PROPS_ID)!.groups = [makeTileGroup('chests', 'Chests', 'object', 1, 1, ['0,0'], { tileOverrides: { 1: CHEST } })]
    },
  })
  await show('Items & Actions')
  await show('New item')
  await enter('Item name', 'Magic lamp')
  await save()

  const choose = async (label: string, option: string) => {
    const select = [...document.querySelectorAll(LABELS)].find(({ textContent }) => textContent === label)!.parentElement!.querySelector('[role="combobox"]')!
    await act(async () => { select.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })) })
    await act(async () => { [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(({ textContent }) => textContent === option)!.click() })
    await editor.wait(500)
  }
  await editor.selectTab('Objects')
  await editor.selectTool('Select')
  await editor.click(CRATE)
  await choose('Condition', 'On interact')
  await choose('Type', 'Collect')
  await choose('Loot', 'Item')
  await choose('Item', 'Magic lamp')
  await editor.wait(AUTOSAVE_DELAY + 500)

  // The engine is cleaned up first and resets all globals, but the editor still needs this one.
  onTestFinished(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true) })
  const { equipment, playerConfig } = api.data.projects[0]
  const { advance, engine, find, player, tap } = createEngine({
    map: structuredClone(api.storedMap(VILLAGE_ID)), objectTypes: resolveObjectTypes(api.data.objectTypes, api.data.tilesets),
    equipment, player: { loadout: playerConfig?.loadout }, spawn: { x: 2, y: 1 },
  })
  const names = () => engine['menu'].items.entries.map(({ name }) => name)
  expect(names()).toEqual([])
  player.direction = 'right'
  tap('k')
  advance(1)
  expect([find('crate-1').properties.currentState, names()]).toEqual(['open', ['Magic lamp']])
})
