// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { FOREST_ID, makeEvent, PROPS_ID, VILLAGE_ID } from './harness/fixtures'
import { AUTOSAVE_DELAY, renderEditor, tilesOf } from './harness/renderEditor'
import type { GameMap, MapObject } from '../model/types'

const CRATE_TILE = 0
const TILE_WITHOUT_OBJECT_TYPE = 2
const VILLAGE_OBJECTS = ['0,3:101', '3,1:100']

const describeObjects = (objects: MapObject[]) => objects.map((object) => `${object.x},${object.y}:${object.objectTypeId}`).sort()

async function openTab(tab: 'Objects' | 'Events', options?: Parameters<typeof renderEditor>[0]) {
  const app = await renderEditor(options)
  await app.editor.selectTab(tab)
  return app
}

async function savedMap({ api, editor }: Awaited<ReturnType<typeof renderEditor>>): Promise<GameMap> {
  await editor.wait(AUTOSAVE_DELAY + 100)
  return api.storedMap(VILLAGE_ID)
}

describe('Objects tab', () => {
  it('places an object of the chosen type and selects it', async () => {
    const app = await openTab('Objects')
    await app.editor.selectTile(CRATE_TILE)
    await app.editor.click([1, 2])

    expect(app.editor.property('Name')).toBe('Crate')
    expect(app.editor.property('Position')).toBe('1, 2')
    const { objects } = await savedMap(app)
    expect(objects).toHaveLength(3)
    expect(objects[2]).toEqual({
      id: expect.any(String),
      objectTypeId: '100',
      x: 1,
      y: 2,
      properties: { objectTypeId: '100', currentState: null, movement: null, interaction: null, solidOverride: null },
    })
    expect(app.api.requests('POST /api/projects/1/object-types')).toHaveLength(0)
  })

  it('places an object in every cell the pointer enters while the button is down', async () => {
    const app = await openTab('Objects')
    await app.editor.selectTile(CRATE_TILE)
    await app.editor.drag([0, 0], [1, 0], [2, 0])

    expect(describeObjects((await savedMap(app)).objects)).toEqual(['0,0:100', '0,3:101', '1,0:100', '2,0:100', '3,1:100'])
  })

  it('replaces an object that starts in the same cell', async () => {
    const app = await openTab('Objects')
    await app.editor.selectTile(CRATE_TILE)
    await app.editor.click([3, 1])

    const { objects } = await savedMap(app)
    expect(describeObjects(objects)).toEqual(VILLAGE_OBJECTS)
    expect(objects.some((object) => object.id === 'crate-1')).toBe(false)
  })

  it('TESS-61: creates two object types when the first one is not created before the click ends', async () => {
    const app = await openTab('Objects', { api: (api) => api.when('POST /api/projects/1/object-types', { delay: 100 }) })
    await app.editor.selectTile(TILE_WITHOUT_OBJECT_TYPE)
    await app.editor.click([1, 2])
    await app.editor.wait(100)
    const { objects } = await savedMap(app)

    const objectType = {
      name: 'Object 2',
      category: 'decoration',
      tilesetId: PROPS_ID,
      spanX: 1,
      spanY: 1,
      config: { visual: { tileIndex: 2, spanX: 1, spanY: 1 }, defaultSolid: false },
    }
    expect(app.api.requests('POST /api/projects/1/object-types')).toEqual([objectType, objectType])
    expect(objects.filter((object) => object.x === 1 && object.y === 2)).toHaveLength(1)
  })

  it('TESS-62: places the object on another map when the map is switched before its type is created', async () => {
    const app = await openTab('Objects', { api: (api) => api.when('POST /api/projects/1/object-types', { delay: 500 }) })
    await app.editor.selectTile(TILE_WITHOUT_OBJECT_TYPE)
    await app.editor.click([1, 2])
    await app.editor.clickText('Forest')
    await app.editor.wait(5000)

    expect(describeObjects(app.api.storedMap(VILLAGE_ID).objects)).toEqual(VILLAGE_OBJECTS)
    expect(app.api.storedMap(FOREST_ID).objects).toEqual([expect.objectContaining({ x: 1, y: 2 })])
  })

  it.each(['Brush', 'Select'] as const)('selects an existing object with the %s tool', async (tool) => {
    const app = await openTab('Objects')
    await app.editor.selectTool(tool)
    await app.editor.click([1, 3]) // second cell of the table
    expect(app.editor.property('Name')).toBe('Table')
    expect(app.editor.property('Position')).toBe('0, 3')

    await app.editor.click([2, 0])
    expect(app.editor.property('Name')).toBeNull()
    await app.editor.wait(AUTOSAVE_DELAY)
    expect(app.api.calls).toEqual([])
  })

  it('turns a tile of the object layer into an object when it is selected', async () => {
    const app = await openTab('Objects', {
      data: (data) => {
        data.maps[0].layers.find((layer) => layer.type === 'object')!.tiles = [{ x: 2, y: 0, tilesetId: PROPS_ID, tileIndex: CRATE_TILE }]
      },
    })
    await app.editor.selectTool('Select')
    await app.editor.press([2, 0])

    const map = await savedMap(app)
    expect(tilesOf(map, 'object')).toEqual([])
    expect(describeObjects(map.objects)).toEqual(['0,3:101', '2,0:100', '3,1:100'])
    expect(app.editor.property('Name')).toBe('Crate')
  })

  it('erases an object with the eraser', async () => {
    const app = await openTab('Objects')
    await app.editor.selectTool('Eraser')
    await app.editor.click([3, 1])

    expect(describeObjects((await savedMap(app)).objects)).toEqual(['0,3:101'])
  })

  it('erases all objects that overlap the erased rectangle', async () => {
    const app = await openTab('Objects')
    await app.editor.selectTool('Eraser')
    await app.editor.drag([1, 3], [4, 0])

    const map = await savedMap(app)
    expect(map.objects).toEqual([])
    expect(tilesOf(map, 'background')).toEqual(['0,0:10/0', '1,0:10/0'])
  })

  it('erases an object with a right click, without a menu', async () => {
    const app = await openTab('Objects')
    await app.editor.rightClick([3, 1])

    expect(app.editor.hasText('Erase tile')).toBe(false)
    expect(describeObjects((await savedMap(app)).objects)).toEqual(['0,3:101'])
  })

  it('does not change the map with the rectangle tool', async () => {
    const app = await openTab('Objects')
    await app.editor.selectTool('Rect')
    await app.editor.drag([0, 0], [4, 3])
    await app.editor.selectTile(TILE_WITHOUT_OBJECT_TYPE)
    await app.editor.wait(AUTOSAVE_DELAY)

    expect(app.api.calls).toEqual([])
  })
})

describe('Events tab', () => {
  it('TESS-48: places two events with one click of the brush', async () => {
    const app = await openTab('Events')
    await app.editor.clickText('NPC')
    await app.editor.click([1, 1])
    await app.editor.wait(100)

    const event = { name: 'npc', x: 1, y: 1, type: 'npc', iconTile: null, properties: {} }
    expect(app.api.requests('POST /api/maps/1/events')).toEqual([event, event])
    expect(app.api.data.events).toHaveLength(3)
  })

  it.each([
    ['Warp', {}],
    ['Checkpoint', {}],
    ['Custom', {}],
    ['Trigger', { interaction: { type: 'trigger', triggerId: '' } }],
    ['Door', { interaction: { type: 'item', itemType: 'small_key', amount: 1, consume: true } }],
    ['Item', { interaction: { type: 'item', itemType: 'small_key', amount: 1, consume: true } }],
  ])('creates a %s event with default properties and selects it', async (label, properties) => {
    const app = await openTab('Events')
    await app.editor.clickText(label)
    await app.editor.press([1, 1])
    await app.editor.wait(100)

    const type = label.toLowerCase()
    expect(app.api.requests('POST /api/maps/1/events')).toEqual([{ name: type, x: 1, y: 1, type, iconTile: null, properties }])
    expect(app.editor.hasText('col 1, row 1')).toBe(true)
  })

  it.each(['Brush', 'Select'] as const)('selects an existing event with the %s tool', async (tool) => {
    const app = await openTab('Events')
    await app.editor.selectTool(tool)
    await app.editor.click([2, 2])
    expect(app.editor.hasText('col 2, row 2')).toBe(true)

    await app.editor.click([0, 1])
    expect(app.editor.hasText('Select an event to edit its properties.')).toBe(true)
    expect(app.api.calls).toEqual([])
  })

  it('TESS-48: deletes an event twice with one click of the eraser', async () => {
    const app = await openTab('Events')
    await app.editor.selectTool('Eraser')
    await app.editor.click([2, 2])
    await app.editor.wait(100)

    expect(app.api.data.events).toEqual([])
    expect(app.api.requests('DELETE /api/events/500')).toHaveLength(2)
  })

  it('deletes all events in the erased rectangle', async () => {
    const app = await openTab('Events', { data: (data) => { data.events.push(makeEvent(501, 3, 3), makeEvent(502, 0, 0)) } })
    await app.editor.selectTool('Eraser')
    await app.editor.drag([4, 3], [2, 2])
    await app.editor.wait(100)

    expect(app.api.data.events.map((event) => event.id)).toEqual([502])
    expect(app.api.saves(VILLAGE_ID)).toHaveLength(0)
  })

  it('deletes an event from the inspector', async () => {
    const app = await openTab('Events')
    await app.editor.clickButton('Delete event')
    await app.editor.wait(100)

    expect(app.api.data.events).toEqual([])
    expect(app.editor.hasText('No events in this map')).toBe(true)
  })

  it('does nothing with the rectangle tool', async () => {
    const app = await openTab('Events')
    await app.editor.clickText('NPC')
    await app.editor.selectTool('Rect')
    await app.editor.drag([0, 0], [4, 3])
    await app.editor.wait(AUTOSAVE_DELAY)

    expect(app.api.calls).toEqual([])
  })
})
