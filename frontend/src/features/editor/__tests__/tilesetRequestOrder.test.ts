// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makePng } from './harness/canvasStub'
import { makeTileGroup } from './harness/fixtures'
import { CAVE_ID, OUTDOOR_ID, PUT_GROUPS, setupTilesets } from './harness/tilesetDialog'

const SAVE_CAVE = `PUT /api/tilesets/${CAVE_ID}/groups`
const ASSIGN = `POST /api/tilesets/${OUTDOOR_ID}/groups/ground/tiles`
const UPLOAD = `PUT /api/tilesets/${OUTDOOR_ID}/tiles/0/0`
const MOVE = `POST /api/tilesets/${OUTDOOR_ID}/groups/ground/tiles/0/0/move`
const ADD_SPRITE = `POST /api/tilesets/${OUTDOOR_ID}/tiles`
const NOT_SAVED = 'Could not save the tileset. Check your connection and try again.'

type Options = Parameters<typeof setupTilesets>[0]

/** Opens "Outdoor" with the source image "tiles.png". */
async function openOutdoor(options?: Options) {
  const app = await setupTilesets(options)
  await app.dialog.openImport('Outdoor')
  await app.dialog.chooseFile(makePng('tiles.png'))
  app.api.calls.length = 0
  return app
}

type App = Awaited<ReturnType<typeof openOutdoor>>

const leave = {
  'closing the dialog': ({ dialog }: App) => dialog.close(),
  'changing the tileset': ({ dialog }: App) => dialog.selectTileset('Cave'),
}
const ways = Object.keys(leave) as (keyof typeof leave)[]

describe('requests that still wait while the tileset is left', () => {
  it.each(ways)('uploads a changed tile before the last save after %s', async (way) => {
    const app = await openOutdoor()
    const { api, changes, dialog, editor, savedGroups } = app
    await dialog.selectTile([0, 0])
    await dialog.openTab('Animation')
    api.when(PUT_GROUPS, { delay: 3000 })
    await dialog.resize('W', '3')
    await dialog.selectTile([0, 0])
    await dialog.click('Add frame')
    await dialog.selectTile([1, 0])
    expect(changes()).toEqual([PUT_GROUPS])
    await leave[way](app)
    await editor.wait(8000)
    expect(changes()).toEqual([PUT_GROUPS, UPLOAD, PUT_GROUPS])
    expect(savedGroups()[0]).toBe('Ground floor 3x1: 0,0>0,0 1,0>1,0')
    // The new frame has the slot that its upload got.
    const slot = api.data.tilesets.find(({ id }) => id === OUTDOOR_ID)!.tileMap!['0,0']
    expect(slot).toMatchObject({ animated: true, frameSlots: [{ col: 0, row: 0 }, { col: 4, row: 0 }] })
  })

  it.each(ways)('leaves out a tile whose upload fails after %s', async (way) => {
    const app = await openOutdoor()
    const { api, changes, dialog, editor, savedGroups } = app
    api.when(ASSIGN, { delay: 2000, status: 500 })
    await dialog.clickSource([0, 0])
    await dialog.addSelected()
    await leave[way](app)
    await editor.wait(3000)
    expect(changes()).toEqual([ASSIGN, PUT_GROUPS])
    expect(savedGroups()[0]).toBe('Ground floor 2x2: 0,0>0,0 1,0>1,0')
    if (way === 'changing the tileset') {
      expect(dialog.error()).toBeNull()
      expect(dialog.layout()).toEqual(['0,0'])
    }
  })

  it.each(ways)('keeps a tile that could not be moved to another tileset after %s', async (way) => {
    const app = await openOutdoor()
    const { api, changes, dialog, editor, savedGroups } = app
    api.when(MOVE, { delay: 2000, status: 500 })
    await dialog.openTileMenu([0, 0])
    await dialog.clickMenu('Move to tileset...')
    await dialog.clickMenu('Cave / Rocks (1x1)')
    await leave[way](app)
    await editor.wait(3000)
    expect(changes()).toEqual([MOVE, PUT_GROUPS])
    expect(savedGroups()[0]).toBe('Ground floor 2x1: 1,0>1,0 0,0>0,0')
    // The message also appears after the change to another tileset.
    if (way === 'changing the tileset') expect(dialog.error()).toBe('Could not move the tile from "Outdoor" to another tileset. Check your connection and try again.')
  })
})

describe('another tileset', () => {
  it('is not changed by the responses for the previous one', async () => {
    const { api, changes, dialog, editor, savedGroups } = await openOutdoor()
    api.when(ASSIGN, { delay: 2000 })
    await dialog.clickSource([0, 0])
    await dialog.addSelected()
    await dialog.selectTileset('Cave')
    await dialog.resize('W', '2')
    expect(changes()).toEqual([ASSIGN])
    await editor.wait(3000)
    // The previous tileset is saved first.
    expect(changes()).toEqual([ASSIGN, PUT_GROUPS, SAVE_CAVE])
    expect(savedGroups()[0]).toBe('Ground floor 2x2: 0,0>0,0 1,0>1,0 4,0>0,1')
    expect(api.requests(SAVE_CAVE)).toMatchObject([[{ id: 'rocks', tiles: ['0,0'], tileRefs: [{ tileId: 1, x: 0, y: 0 }] }]])
    expect(dialog.layout()).toEqual(['0,0 | -'])
  })

  it('does not get a state sprite that was still uploading', async () => {
    const { api, changes, dialog, editor } = await openOutdoor({
      outdoorGroups: [
        makeTileGroup('ground', 'Ground', 'floor', 2, 1, ['0,0', '1,0']),
        makeTileGroup('objects', 'Objects', 'object', 1, 1, ['3,0'], {
          tileOverrides: { 4: { isStateful: true, stateDefs: [{ id: 'closed', name: 'Closed', sprite: { tileIndex: 3 }, collision: 'solid' }] } },
        }),
      ],
    })
    await dialog.selectGroup('Objects')
    await dialog.selectTile([0, 0])
    await dialog.openTab('States')
    api.when(ADD_SPRITE, { delay: 2000 })
    await dialog.pickStateSprite(1)
    await dialog.clickSource([48, 0])
    await dialog.selectTileset('Cave')
    await editor.wait(3000)
    expect(changes()).toEqual([ADD_SPRITE])
    expect(dialog.layout()).toEqual(['0,0'])
    expect(dialog.error()).toBeNull()
  })

  it('keeps the message of a failed save, and "Try again" saves the previous tileset', async () => {
    const { api, changes, dialog, savedGroups } = await openOutdoor()
    api.when(PUT_GROUPS, { status: 500 })
    await dialog.resize('W', '3')
    expect(dialog.hasText(NOT_SAVED)).toBe(true)
    await dialog.selectTileset('Cave')
    // Leaving it is another try.
    expect(changes()).toEqual([PUT_GROUPS, PUT_GROUPS])
    expect(dialog.hasText(NOT_SAVED)).toBe(true)

    api.when(PUT_GROUPS, {})
    await dialog.clickText('Try again')
    expect(changes()).toEqual([PUT_GROUPS, PUT_GROUPS, PUT_GROUPS])
    expect(savedGroups()[0]).toBe('Ground floor 3x1: 0,0>0,0 1,0>1,0')
    expect(dialog.error()).toBeNull()
  })
})
