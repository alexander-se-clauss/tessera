// @vitest-environment happy-dom
import { act } from 'react'
import { readPlacementHelp } from './harness/placementHelp'
import { describe, expect, it } from 'vitest'
import { MAP_CELL_DISPLAY_SIZE } from '../model/mapConstants'
import type { GameMap, PlacedEnemy } from '../model/types'
import { stubCanvas } from './harness/canvasStub'
import { inputWithCaption, required } from './harness/elements'
import { type EditorData, HERO_ID, makeAudioClip, makeEnemyType, makeObject, VILLAGE_ID } from './harness/fixtures'
import { AUTOSAVE_DELAY, renderEditor, tilesOf } from './harness/renderEditor'
import { makeFrame, makeSprite, makeState, setHero } from './harness/spriteDialog'

const SLIME: PlacedEnemy = { id: 'slime', enemyTypeId: '7', x: 2, y: 0, facing: 'left', returns: 'on_room_exit' }

function withTypes(data: EditorData) {
  setHero(data, makeSprite(HERO_ID, 'Hero', [makeState('walk_down', [makeFrame(0, 0)]), makeState('walk_left', [makeFrame(16, 0)])]))
  data.enemyTypes = [makeEnemyType('7', 'Slime'), makeEnemyType('8', 'Bat')]
}
const withSlime = (data: EditorData) => {
  withTypes(data)
  data.maps = data.maps.map((map) => (map.id === VILLAGE_ID ? { ...map, enemies: [SLIME] } : map))
}

async function openTab(data?: (data: EditorData) => void) {
  const app = await renderEditor({ data })
  const { drawnOn } = stubCanvas()
  const { editor } = app
  await editor.selectTab('Enemies')
  await editor.wait(100)
  const layer = () => required(document.querySelector<HTMLElement>('[data-testid="enemy-layer"]'), 'enemy layer')
  return {
    ...app,
    drawnOn,
    layer,
    shown: () => [...layer().querySelectorAll('[role="img"]')].map((element) => element.getAttribute('aria-label')),
    stored: (): GameMap => app.api.storedMap(VILLAGE_ID),
    enter: (label: string, value: string) => act(async () => {
      const input = required(document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`), label)
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }),
    save: () => editor.wait(AUTOSAVE_DELAY + 500),
  }
}

it('TESS-454: saves Returns independently for two placements of the same type', async () => {
  const { editor, stored } = await openTab(withTypes)
  await editor.clickButton('Slime')
  await editor.click([2, 1])
  await editor.click([3, 1])
  const field = () => required(document.querySelector<HTMLElement>('[aria-label="Returns"]'), 'Returns')
  expect(field().textContent).toBe('On leaving the map')
  await act(async () => { field().dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })) })
  const options = [...document.querySelectorAll<HTMLElement>('[role="option"]')]
  expect(options.map(({ textContent }) => textContent)).toEqual(['Never', 'On leaving the map', 'On respawn'])
  await act(async () => options[2].click())
  await editor.clickTree('Forest')
  await editor.wait(500)
  expect(stored().enemies.map(({ x, returns }) => [x, returns])).toEqual([[2, 'on_room_exit'], [3, 'on_respawn']])
  await editor.clickTree('Village')
  await editor.wait(500)
  await editor.selectTool('Select')
  await editor.click([3, 1])
  expect(field().textContent).toBe('On respawn')
})

it('TESS-482: a placed enemy has its own fight music and can be a boss', async () => {
  const { editor, stored, save } = await openTab((data) => {
    withSlime(data)
    data.audioClips.push(makeAudioClip('duel', 'Duel', 'music'), makeAudioClip('dragon', 'Dragon', 'music'))
    data.projects[0].sounds = { battleMusic: 'custom:duel', bossMusic: 'custom:dragon' }
  })
  await editor.selectTool('Select')
  await editor.click([2, 0])
  const field = () => required([...document.querySelectorAll<HTMLElement>('[role="combobox"]')].find(({ textContent }) => /Project default|Dragon/.test(textContent ?? '')), 'Fight music')
  expect(field().textContent).toBe('Project default (Duel)')
  await act(async () => required(document.querySelector<HTMLElement>('input[aria-label="Boss"]'), 'Boss').click())
  expect(field().textContent).toBe('Project default (Dragon)')
  await act(async () => { field().dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })) })
  await act(async () => required([...document.querySelectorAll<HTMLElement>('[role="option"]')].find(({ textContent }) => textContent === 'Dragon'), 'Dragon').click())
  await save()
  expect(stored().enemies).toEqual([{ ...SLIME, isBoss: true, music: 'custom:dragon' }])
})

it('TESS-509: an enemy takes the fight music of its map, but a boss does not', async () => {
  const { editor } = await openTab((data) => {
    withSlime(data)
    data.projects[0].sounds = {}
    data.maps[0].fightMusic = 'off'
  })
  await editor.selectTool('Select')
  await editor.click([2, 0])
  const texts = () => [...document.querySelectorAll('[role="combobox"]')].map(({ textContent }) => textContent)
  expect(texts()).toContain('Map default (none)')
  await act(async () => required(document.querySelector<HTMLElement>('input[aria-label="Boss"]'), 'Boss').click())
  expect(texts()).toContain('Project default (none)')
})

it('TESS-509: creates a sound event for the end of the battle and opens it, without a change of the enemies', async () => {
  const { editor, api, stored } = await openTab(withSlime)
  const before = structuredClone(stored().enemies)
  await editor.clickButton('Change music after battle')
  await editor.wait(500)
  expect(api.requests('POST /api/maps/1/events')).toEqual([
    expect.objectContaining({ name: 'After battle', type: 'sound', properties: { activation: 'on_all_defeated', sound: { action: 'music' } } }),
  ])
  const texts = [...document.querySelectorAll('[role="combobox"]')].map(({ textContent }) => textContent)
  expect(texts).toEqual(expect.arrayContaining(['Change the music', 'All defeated']))
  expect(stored().enemies).toEqual(before)
  await editor.clickButton('Enemies')
  await editor.wait(300)
  expect(editor.hasButton('Open “After battle”')).toBe(true)
  expect(editor.hasButton('Change music after battle')).toBe(false)
})

describe('TESS-409: placing enemies', () => {
  it('stores a placed enemy when the map is left, and shows it after loading', async () => {
    const { editor, shown, stored } = await openTab(withTypes)
    await editor.clickButton('Bat')
    await editor.click([2, 1])
    expect(shown()).toEqual(['Bat at 2, 1'])
    await editor.clickButton('Left')

    await editor.clickTree('Forest')
    await editor.wait(500)
    expect(stored().enemies).toEqual([{ id: expect.any(String), enemyTypeId: '8', x: 2, y: 1, facing: 'left', returns: 'on_room_exit' }])
    expect(shown()).toEqual([])

    await editor.clickTree('Village')
    await editor.wait(500)
    expect(shown()).toEqual(['Bat at 2, 1'])
  })

  it('moves, turns and deletes an enemy without touching the rest of the map', async () => {
    const app = await openTab(withSlime)
    const { editor, shown, stored, enter, save } = app
    const before = stored()
    await editor.selectTool('Select')
    await editor.drag([2, 0], [3, 0], [3, 2])
    expect(shown()).toEqual(['Slime at 3, 2'])
    await enter('Column', '1')
    await editor.clickButton('Up')
    await save()
    expect(stored().enemies).toEqual([{ ...SLIME, x: 1, y: 2, facing: 'up' }])

    await editor.rightClick([1, 2])
    await save()
    expect(shown()).toEqual([])
    expect(stored().enemies).toEqual([])
    expect(stored().objects).toEqual(before.objects)
    expect(tilesOf(stored(), 'background')).toEqual(tilesOf(before, 'background'))
  })

  it('draws the start direction with the corner of the collision box in the cell, and dims it on other tabs', async () => {
    const { editor, layer, drawnOn } = await openTab(withSlime)
    const image = required(layer().querySelector<HTMLElement>('[role="img"]'), 'enemy')
    expect([image.style.left, image.style.top]).toEqual(['88px', '0px'])
    const frame = image.firstElementChild as HTMLElement
    expect([frame.style.left, frame.style.top]).toEqual(['-5.5px', '-16.5px'])

    await editor.selectTool('Select')
    await editor.click([2, 0])
    const sourceX = () => drawnOn(layer().querySelector('canvas')!).at(-1)?.source[0]
    await editor.clickButton('Down')
    await editor.wait(100)
    expect(sourceX()).toBe(0)
    await editor.clickButton('Left')
    await editor.wait(100)
    expect(sourceX()).toBe(16)

    expect(layer().style.opacity).toBe('1')
    await editor.selectTab('Background')
    expect(layer().style.opacity).toBe('0.62')
    await editor.selectTab('Collision')
    expect(layer().style.opacity).toBe('0.28')
  })

  it('keeps the placed enemy after a version conflict', async () => {
    const { api, editor, stored, save } = await openTab(withSlime)
    api.changeMapElsewhere(VILLAGE_ID, { name: 'Harbor', enemies: [] })
    await editor.clickButton('Bat')
    await editor.click([4, 1])
    await save()
    expect(stored().enemies).toEqual([])

    await editor.clickButton('Resolve')
    await editor.clickButton('Keep my changes')
    await editor.wait(2000)
    expect(stored().enemies.map(({ enemyTypeId, x, y }) => [enemyTypeId, x, y])).toEqual([['7', 2, 0], ['8', 4, 1]])
  })
})

describe('TESS-409: enemy types', () => {
  it('leads to the dialog while the project has none', async () => {
    const { editor } = await openTab()
    expect(editor.hasText('This project has no enemies yet.')).toBe(true)
    await editor.clickButton('Configure enemies')
    await editor.wait(500)
    expect(editor.openDialogs()).toEqual(['Configure Enemies'])
  })

  it('opens the type of the selected enemy in the dialog', async () => {
    const { editor } = await openTab((data) => {
      withSlime(data)
      data.maps = data.maps.map((map) => (map.id === VILLAGE_ID ? { ...map, enemies: [{ ...SLIME, enemyTypeId: '8' }] } : map))
    })
    await editor.selectTool('Select')
    await editor.click([2, 0])
    await editor.clickButton('Edit enemy type')
    await editor.wait(500)
    expect(inputWithCaption(required(document.querySelector('[role="dialog"]'), 'dialog'), 'Enemy name').value).toBe('Bat')
  })

  it('warns while the enemy stands in something solid', async () => {
    const { editor } = await openTab((data) => {
      withSlime(data)
      const village = data.maps.find(({ id }) => id === VILLAGE_ID)!
      village.layers.find(({ type }) => type === 'collision')!.tiles.push({ x: 2, y: 0, tilesetId: null, tileIndex: 0 })
    })
    const warning = 'This enemy stands in something solid. Move it to a free place.'
    await editor.selectTool('Select')
    await editor.click([2, 0])
    expect(editor.hasText(warning)).toBe(true)
    await editor.drag([2, 0], [3, 2])
    expect(editor.hasText(warning)).toBe(false)
  })
})

it('TESS-412: shows the ranges around the selected enemy, only in its tab', async () => {
  const { editor } = await openTab((data) => {
    withSlime(data)
    data.enemyTypes[0].config.senses = { range: 2, giveUpRange: 3, needsClearView: true, reaction: 'follow', followSpeed: 2 }
  })
  const radii = () => [...document.querySelectorAll('[data-testid="enemy-range"] circle')].map((circle) => Number(circle.getAttribute('r')) / MAP_CELL_DISPLAY_SIZE)
  expect(radii()).toEqual([])
  await editor.selectTool('Select')
  await editor.click([2, 0])
  expect(radii()).toEqual([2, 3])
  await editor.selectTab('Objects')
  await editor.wait(100)
  expect(radii()).toEqual([])
})

describe('TESS-415: sending a trigger', () => {
  const TAKEN = 'Trigger ID already in use on this map'
  const toggle = () => act(async () => { required(document.querySelector<HTMLInputElement>('input[aria-label="Sends trigger"]'), 'switch').click() })

  it('is off at first, and is stored with the map until it is switched off', async () => {
    const { editor, save, stored } = await openTab(withSlime)
    await editor.selectTool('Select')
    await editor.click([2, 0])
    expect(document.querySelector<HTMLInputElement>('input[aria-label="Sends trigger"]')?.checked).toBe(false)
    await toggle()
    await editor.typeInto('Trigger ID', 'door')
    await save()
    expect(stored().enemies).toEqual([{ ...SLIME, triggerId: 'door' }])

    await editor.clickTree('Forest')
    await editor.wait(500)
    await editor.clickTree('Village')
    await editor.wait(500)
    await editor.click([2, 0])
    expect(editor.fieldValue('Trigger ID')).toBe('door')

    await toggle()
    await save()
    expect(stored().enemies).toEqual([{ ...SLIME, triggerId: null }])
  })

  it('reports an ID that an object sends, but not the shared use by enemies', async () => {
    const { editor } = await openTab((data) => {
      withTypes(data)
      const object = makeObject('lever', '100', 0, 2)
      const lever = { ...object, properties: { ...object.properties, emitter: { triggerId: 'lever', condition: 'on_touched' as const } } }
      const enemies = [{ ...SLIME, triggerId: 'door' }, { ...SLIME, id: 'other', x: 3, triggerId: 'door' }]
      data.maps = data.maps.map((map) => (map.id === VILLAGE_ID ? { ...map, enemies, objects: [lever] } : map))
    })
    await editor.selectTool('Select')
    await editor.click([2, 0])
    expect(await readPlacementHelp('sending triggers')).toBe('Sent once all 2 enemies with this ID are defeated.')
    expect(editor.hasText(TAKEN)).toBe(false)
    await editor.typeInto('Trigger ID', 'lever')
    expect(editor.hasText(TAKEN)).toBe(true)
  })
})
