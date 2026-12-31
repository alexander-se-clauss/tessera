// @vitest-environment happy-dom
import { act } from 'react'
import { expect, it } from 'vitest'
import { LABELS, required } from './harness/elements'
import { makeEnemyType, makeEvent, makeTileGroup, PROPS_ID, HERO_ID } from './harness/fixtures'
import { openPlayerMenu } from './harness/playerMenuDialog'
import { stubCanvas } from './harness/canvasStub'
import { renderEditor } from './harness/renderEditor'
import { makeFrame, makeSprite, makeState, setHero } from './harness/spriteDialog'

const CRATE = [3, 1] as const
const select = (label: string) => required(
  [...document.querySelectorAll(LABELS)].find(({ textContent }) => textContent === label)?.parentElement?.querySelector('[role="combobox"]')
    ?? document.querySelector(`[role="combobox"][aria-label="${label}"]`), `select "${label}"`,
)
const openSelect = (label: string) => act(async () => { select(label).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })) })
const option = (name: string) => required([...document.querySelectorAll<HTMLElement>('[role="option"]')].find(({ textContent }) => textContent === name), `option "${name}"`)

it('TESS-475: a new HUD icon is also shown for loot, in the open and in the closed select', async () => {
  const menu = await openPlayerMenu()
  await menu.choose('Rupee', [16, 0])
  await menu.save()
  const { editor } = menu
  await editor.selectTab('Objects')
  await editor.selectTool('Select')
  await editor.click(CRATE)
  await openSelect('Type')
  await act(async () => { option('Collect').click() })
  await editor.wait(500)

  const isCustom = (element: Element) => {
    const canvas = required(element.querySelector('canvas'), 'icon')
    // The stub knows only copied images. Built-in icons are drawn pixel by pixel.
    return canvas.getContext('2d') !== null && canvas.toDataURL().includes(`/assets/${HERO_ID}.png`)
  }
  expect(select('Loot').textContent).toBe('Rupee')
  expect(isCustom(select('Loot'))).toBe(true)
  await openSelect('Loot')
  expect(isCustom(option('Rupee'))).toBe(true)
  expect(isCustom(option('Small key'))).toBe(false)
})

it('TESS-475: states of an object have the picture of their tile, and an absent one has none', async () => {
  const { editor } = await renderEditor({
    data: (data) => {
      const stateDefs = [
        { id: 'closed', name: 'Closed', collision: 'solid', sprite: { tileIndex: 0 } },
        { id: 'open', name: 'Open', collision: 'solid', sprite: { tileIndex: 2 } },
        { id: 'gone', name: 'Gone', collision: 'passable', sprite: { tileIndex: 1 }, absent: true },
      ]
      const chest = { isStateful: true, stateDefs, stateTransitions: [{ id: 't', fromStateId: 'closed', toStateId: 'open' }] }
      data.tilesets.find(({ id }) => id === PROPS_ID)!.groups = [makeTileGroup('chests', 'Chests', 'object', 1, 1, ['0,0'], { tileOverrides: { 1: chest } })]
    },
  })
  const canvas = stubCanvas()
  await editor.selectTab('Objects')
  await editor.selectTool('Select')
  await editor.click(CRATE)
  const picture = (element: Element) => {
    const shown = element.querySelector('canvas')
    return shown && canvas.sectionsOn(shown)
  }
  expect(picture(select('Initial state'))).toBe('/assets/20.png 0,0 16x16')
  await openSelect('Initial state')
  expect(picture(option('Open'))).toBe('/assets/20.png 32,0 16x16')
  expect(picture(option('Gone'))).toBeNull()
  expect(editor.hasText('Closed → Open')).toBe(false)
})

it('TESS-475: enemy types are shown with the idle frame of their sprite', async () => {
  const { editor } = await renderEditor({
    data: (data) => {
      setHero(data, makeSprite(HERO_ID, 'Hero', [makeState('idle', [makeFrame(0, 0)])]), makeSprite(31, 'Bat', [makeState('idle_down', [makeFrame(16, 16)])]))
      data.enemyTypes = [makeEnemyType('slime', 'Slime'), makeEnemyType('bat', 'Bat', { spriteId: 31 }), makeEnemyType('ghost', 'Ghost', { spriteId: 99 })]
      data.maps[0].enemies = [{ id: 'e1', enemyTypeId: 'bat', x: 2, y: 1, facing: 'up', returns: 'never', triggerId: null }]
    },
  })
  const canvas = stubCanvas()
  await editor.selectTab('Enemies')
  await editor.selectTool('Select')
  await editor.click([2, 1])
  await editor.wait(100)
  const picture = (element: Element) => { const frame = element.querySelector('canvas'); return frame && canvas.sectionsOn(frame) }
  expect(picture(select('Enemy type'))).toBe('/assets/31.png 16,16 16x16')
  await openSelect('Enemy type')
  await editor.wait(100)
  expect(picture(option('Slime'))).toBe('/assets/30.png 0,0 16x16')
  expect(picture(option('Ghost'))).toBeNull()
})

it('TESS-475: the event list shows what an event requires', async () => {
  const { editor } = await renderEditor({
    data: (data) => { data.events = [makeEvent(500, 2, 2, { type: 'trigger', name: 'Gate', properties: { interaction: { type: 'item', itemType: 'rupee', amount: 5 } } })] },
  })
  await editor.selectTab('Events')
  const text = required([...document.querySelectorAll('p')].find(({ textContent }) => textContent === 'requires: rupee x5'), 'requirement')
  expect(text.querySelector('[aria-hidden="true"] canvas')).not.toBeNull()
})
