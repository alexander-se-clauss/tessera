// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import type { TilesetRequest } from '../tilesets'
import { makeTileGroup } from './harness/fixtures'
import { renderEditor } from './harness/renderEditor'
import { OUTDOOR_ID, PUT_GROUPS, setupTilesets } from './harness/tilesetDialog'

const CREATE = 'POST /api/projects/1/tilesets'
const UPDATE = `PUT /api/tilesets/${OUTDOOR_ID}`

async function openEdit(options?: Parameters<typeof setupTilesets>[0], tileset = 'Outdoor') {
  const app = await setupTilesets(options)
  await app.dialog.openEdit(tileset)
  app.api.calls.length = 0
  return app
}

// The name and the dialog that follows are tested in `editorDialogs.test.ts`.
describe('creating a tileset', () => {
  async function openCreate() {
    const app = await renderEditor()
    await app.editor.openMenu('Assets', 'New Tileset…')
    return app
  }

  it('sends the trimmed name, the type and the tile size', async () => {
    const { api, editor } = await openCreate()
    await editor.typeInto('Name', '  Chairs ')
    await editor.chooseInDialog('Object')
    await editor.typeInto('Tile width', '32')
    await editor.typeInto('Tile height', '24')
    await editor.clickButton('Create')
    await editor.wait(1000)

    expect(api.requests(CREATE)).toEqual([{ name: 'Chairs', type: 'object', tileWidth: 32, tileHeight: 24 }])
  })

  it.each([
    ['4', '100', 8, 64],
    ['', '0', 16, 16],
  ])('limits the tile size "%s" x "%s" to %i x %i', async (width, height, tileWidth, tileHeight) => {
    const { api, editor } = await openCreate()
    await editor.typeInto('Name', 'Chairs')
    await editor.typeInto('Tile width', width)
    await editor.typeInto('Tile height', height)
    await editor.clickButton('Create')
    await editor.wait(1000)

    expect(api.requests(CREATE)).toMatchObject([{ tileWidth, tileHeight }])
  })

  it('needs a name that is not blank', async () => {
    const { editor } = await openCreate()
    expect(editor.isButtonDisabled('Create')).toBe(true)
    await editor.typeInto('Name', '  ')
    expect(editor.isButtonDisabled('Create')).toBe(true)
  })

  it('is empty again after a tileset was created', async () => {
    const { editor } = await openCreate()
    await editor.typeInto('Name', 'Chairs')
    await editor.typeInto('Tile width', '32')
    await editor.clickButton('Create')
    await editor.wait(1000)
    await editor.clickButton('Close')
    await editor.wait(1000)

    await editor.openMenu('Assets', 'New Tileset…')
    expect(['Name', 'Tile width', 'Tile height'].map(editor.fieldValue)).toEqual(['', '16', '16'])
  })
})

it('reports a tileset that could not be created and keeps the input', async () => {
  const { api, editor } = await renderEditor()
  await editor.openMenu('Assets', 'New Tileset…')
  await editor.typeInto('Name', 'Chairs')
  await editor.typeInto('Tile width', '32')
  api.when(CREATE, { status: 500 })
  await editor.clickButton('Create')
  await editor.wait(1000)
  expect(document.querySelector('[role="alert"]')?.textContent).toBe('Could not create the tileset. Check your connection and try again.')
  expect(['Name', 'Tile width'].map(editor.fieldValue)).toEqual(['Chairs', '32'])

  api.when(CREATE, {})
  await editor.clickButton('Create')
  await editor.wait(1000)
  expect(api.requests(CREATE)).toHaveLength(2)
  expect(document.querySelector('[role="alert"]')).toBeNull()
})

describe('changes of a tileset that could not be saved', () => {
  const MESSAGE = 'Could not save the tileset. Check your connection and try again.'
  const tileset = (api: Awaited<ReturnType<typeof openEdit>>['api']) => api.data.tilesets.find((candidate) => candidate.id === OUTDOOR_ID)!

  it('keeps changed groups on the screen and saves them with "Try again"', async () => {
    const { api, dialog } = await openEdit()
    api.when(PUT_GROUPS, { status: 500 })
    await dialog.type('Name', 'Grass')
    expect(dialog.hasText(MESSAGE)).toBe(true)
    expect(dialog.value('Name')).toBe('Grass')

    api.when(PUT_GROUPS, {})
    await dialog.clickText('Try again')
    expect(dialog.error()).toBeNull()
    expect(tileset(api).groups[0].name).toBe('Grass')
  })

  it('keeps a changed name, and saves it with "Try again"', async () => {
    const { api, dialog } = await openEdit()
    api.when(UPDATE, { status: 500 })
    await dialog.type('Tileset name', 'Meadow')
    await dialog.leave('Tileset name')
    expect(dialog.hasText(MESSAGE)).toBe(true)
    expect(dialog.value('Tileset name')).toBe('Meadow')

    api.when(UPDATE, {})
    await dialog.clickText('Try again')
    expect(dialog.error()).toBeNull()
    expect(tileset(api).name).toBe('Meadow')
  })

  it('saves a changed type with "Try again"', async () => {
    const { api, dialog } = await openEdit()
    api.when(UPDATE, { status: 409, body: { message: 'The tileset is in use.' } })
    await dialog.choose('Tileset type', 'Object')
    expect(dialog.hasText('Could not save the tileset. The tileset is in use.')).toBe(true)

    api.when(UPDATE, {})
    await dialog.clickText('Try again')
    expect(dialog.error()).toBeNull()
    expect(dialog.value('Tileset type')).toBe('Object')
  })

  it('does not lose the groups when another change is saved', async () => {
    const { api, dialog } = await openEdit()
    api.when(PUT_GROUPS, { status: 500 })
    await dialog.type('Name', 'Grass')
    await dialog.type('Tileset name', 'Meadow')
    await dialog.leave('Tileset name')
    expect(tileset(api).name).toBe('Meadow')
    expect(dialog.value('Name')).toBe('Grass')
    expect(dialog.hasText(MESSAGE)).toBe(true)
  })

  it('is saved together with the next change, which removes the message', async () => {
    const { api, dialog, savedGroups } = await openEdit()
    api.when(PUT_GROUPS, { status: 500 })
    await dialog.type('Name', 'Grass')
    api.when(PUT_GROUPS, {})
    await dialog.resize('H', '2')
    expect(dialog.error()).toBeNull()
    expect(savedGroups()[0]).toBe('Grass floor 2x2: 0,0>0,0 1,0>1,0')
  })

  it('has no message after opening the dialog again', async () => {
    const { api, dialog } = await openEdit()
    api.when(PUT_GROUPS, { status: 500 })
    await dialog.type('Name', 'Grass')
    await dialog.close()
    await dialog.openEdit('Outdoor')
    expect(dialog.error()).toBeNull()
    expect(dialog.value('Name')).toBe('Ground')
  })
})

// The same scenarios as for the import dialog in `tilesetImport.test.ts`.
describe('slow saves', () => {
  it('saves only the latest state after a slow save', async () => {
    const { api, changes, dialog, editor, savedGroups } = await openEdit()
    api.when(PUT_GROUPS, { delay: 2000 })
    await dialog.resize('W', '3')
    await dialog.resize('W', '4')
    await dialog.resize('W', '5')
    expect(changes()).toEqual([PUT_GROUPS])
    await editor.wait(2000)
    expect(changes()).toEqual([PUT_GROUPS, PUT_GROUPS])
    expect(savedGroups()[0]).toContain('Ground floor 5x')
    expect(dialog.value('W')).toBe('5')
    await editor.wait(2000)
    expect(changes()).toHaveLength(2)
  })

  it('finishes a waiting save after closing the dialog', async () => {
    const { api, changes, dialog, editor, savedGroups } = await openEdit()
    api.when(PUT_GROUPS, { delay: 2000 })
    await dialog.resize('W', '3')
    await dialog.type('Name', 'Grass')
    await dialog.close()
    await editor.wait(5000)
    expect(changes()).toEqual([PUT_GROUPS, PUT_GROUPS])
    expect(savedGroups()[0]).toContain('Grass floor 3x')
  })

  it('shows the saved groups after opening the dialog during a save', async () => {
    const { api, dialog, editor } = await openEdit()
    api.when(PUT_GROUPS, { delay: 2000 })
    await dialog.type('Name', 'Grass')
    await dialog.close()
    await dialog.openEdit('Outdoor')
    await editor.wait(3000)
    expect(dialog.value('Name')).toBe('Grass')
  })

  it('saves name and type of the tileset after the groups, and none of them gets lost', async () => {
    const { api, changes, dialog, editor } = await openEdit()
    api.when(PUT_GROUPS, { delay: 5000 })
    api.when(UPDATE, { delay: 2000 })
    await dialog.resize('W', '3')
    await dialog.choose('Tileset type', 'Object')
    await dialog.type('Tileset name', 'Meadow')
    await dialog.leave('Tileset name')
    expect(changes()).toEqual([PUT_GROUPS])
    await editor.wait(10000)
    expect(changes()).toEqual([PUT_GROUPS, UPDATE, UPDATE])
    expect(api.requests<TilesetRequest>(UPDATE).at(-1)).toMatchObject({ name: 'Meadow', type: 'object' })
  })

  it('keeps the positions of the tiles after reopening', async () => {
    const { dialog } = await openEdit()
    await dialog.resize('W', '3')
    await dialog.dragTile([1, 0], [2, 0])
    await dialog.close()
    await dialog.openEdit('Outdoor')
    expect(dialog.layout()).toEqual(['0,0 | - | 1,0'])
  })
})

describe('editing a tileset', () => {
  it('changes whether the tiles of a group are solid by default', async () => {
    const { dialog, savedGroup } = await openEdit()
    await dialog.toggleOption('Tiles are solid by default')
    expect(savedGroup('ground')).toMatchObject({ type: 'floor', solid: true, metadata: { solid: true, defaultCollision: 'solid' } })
    await dialog.close()
    await dialog.openEdit('Outdoor')
    expect(dialog.isChecked('Tiles are solid by default')).toBe(true)
  })

  it('does not save an empty group name', async () => {
    const { changes, dialog } = await openEdit()
    await dialog.type('Name', ' ')
    expect(changes()).toEqual([])
    await dialog.leave('Name')
    expect(dialog.value('Name')).toBe('Ground')
  })

  it('shows the groups and the layout of the selected group', async () => {
    const { dialog } = await openEdit()
    await dialog.openTilesetSettings()
    expect(dialog.value('Tileset name')).toBe('Outdoor')
    expect(dialog.value('Tileset type')).toBe('Background')
    expect(['2x1 · 2 tiles', '1x1 · 1 tile'].map(dialog.hasText)).toEqual([true, true])
    expect(['Name', 'W', 'H'].map((label) => dialog.value(label))).toEqual(['Ground', '2', '1'])
    expect(dialog.value('Type')).toBe('Floor')
    expect(dialog.layout()).toEqual(['0,0 | 1,0'])

    await dialog.selectGroup('Walls')
    expect(['Name', 'W', 'H'].map((label) => dialog.value(label))).toEqual(['Walls', '1', '1'])
    expect(dialog.value('Type')).toBe('Wall')
    expect(dialog.layout()).toEqual(['2,0'])
  })

  it('recognizes groups by their upper left tile', async () => {
    const { dialog } = await openEdit()
    expect(dialog.groupPictures()).toEqual(['0,0', '2,0', '3,0'])
    await dialog.dragTile([0, 0], [1, 0])
    expect(dialog.groupPictures()[0]).toBe('1,0')
  })

  it('explains the next step for a group without tiles', async () => {
    const { dialog } = await openEdit()
    await dialog.selectGroup('Walls')
    await dialog.removeTile([0, 0])
    expect(dialog.hasText('No tiles yet. Cut them from an image.')).toBe(true)
    await dialog.clickText('Add tiles from image')
    expect(dialog.hasText('No tiles yet. Select them in the source image to add them to this group.')).toBe(true)
    await dialog.selectGroup('Ground')
    expect(dialog.hasText('No tiles yet. Select them in the source image to add them to this group.')).toBe(false)
  })

  it('saves a new name when leaving the field', async () => {
    const { api, dialog } = await openEdit()
    await dialog.type('Tileset name', ' Meadow ')
    expect(api.requests(UPDATE)).toEqual([])
    await dialog.leave('Tileset name')

    expect(api.requests(UPDATE)).toEqual([{
      name: 'Meadow',
      type: 'background',
      assetType: 'environment',
      tileWidth: 16,
      tileHeight: 16,
      columns: 16,
      rows: 1,
      margin: 0,
      spacing: 0,
      metadata: { type: 'background' },
    }])
    expect(dialog.value('Tileset name')).toBe('Meadow')
  })

  it('saves a new name when the settings are closed with Escape', async () => {
    const { api, dialog, editor } = await openEdit()
    await dialog.type('Tileset name', 'Meadow')
    await dialog.closeTilesetSettings()
    expect(api.requests(UPDATE)).toMatchObject([{ name: 'Meadow' }])
    expect(editor.openDialogs()).toEqual(['Edit tileset'])
  })

  it.each(['Outdoor', '  '])('does not save the name "%s"', async (name) => {
    const { changes, dialog } = await openEdit()
    await dialog.type('Tileset name', name)
    await dialog.leave('Tileset name')
    expect(changes()).toEqual([])
    expect(dialog.value('Tileset name')).toBe(name)
  })

  it('changes the type of the tileset, after which all groups are object groups', async () => {
    const { api, changes, dialog, savedGroups } = await openEdit()
    await dialog.choose('Tileset type', 'Object')
    expect(api.requests<TilesetRequest>(UPDATE)).toMatchObject([{ name: 'Outdoor', type: 'object', metadata: { type: 'object' } }])
    expect(changes()).toEqual([UPDATE])
    expect(dialog.value('Tileset type')).toBe('Object')

    await dialog.resize('H', '2')
    expect(savedGroups()).toEqual(['Ground object 2x2: 0,0>0,0 1,0>1,0', 'Walls object 1x1: 2,0>0,0', 'Objects object 1x1: 3,0>0,0'])
  })

  it('saves all groups with every letter of a new group name', async () => {
    const { api, dialog, savedGroups } = await openEdit()
    await dialog.type('Name', 'Gras')
    await dialog.type('Name', 'Grass')
    expect(api.requests(PUT_GROUPS)).toHaveLength(2)
    expect(savedGroups()).toEqual(['Grass floor 2x1: 0,0>0,0 1,0>1,0', 'Walls wall 1x1: 2,0>0,0', 'Objects object 1x1: 3,0>0,0'])
    expect(api.requests<unknown[]>(PUT_GROUPS)[1][0]).toEqual({
      id: 'ground',
      name: 'Grass',
      type: 'floor',
      orderIndex: 0,
      solid: false,
      metadata: { width: 2, height: 1, tileType: 'floor', solid: false, defaultCollision: 'none', collisionBehavior: 'group', tileOverrides: {} },
      tileRefs: [{ tileId: 1, x: 0, y: 0 }, { tileId: 2, x: 1, y: 0 }],
      tiles: ['0,0', '1,0'],
    })
    expect(dialog.value('Name')).toBe('Grass')
  })

  it.each([
    ['Wall', 'wall', true, 'solid'],
    ['Water', 'water', false, 'none'],
  ])('changes the type of a group to %s', async (option, tileType, solid, defaultCollision) => {
    const { dialog, savedGroup } = await openEdit()
    await dialog.choose('Type', option)
    expect(savedGroup('ground')).toMatchObject({ type: tileType, solid, metadata: { tileType, solid, defaultCollision } })
    expect(dialog.value('Type')).toBe(option)
  })

  it('enlarges a group', async () => {
    const { dialog } = await openEdit()
    await dialog.resize('W', '3')
    await dialog.resize('H', '2')
    expect(dialog.layout()).toEqual(['0,0 | 1,0 | -', '- | - | -'])
  })

  it('keeps tiles outside of a smaller group as unplaced tiles, and restores them', async () => {
    const { dialog, savedGroups } = await openEdit()
    await dialog.resize('W', '1')
    expect(savedGroups()[0]).toBe('Ground floor 1x1: 0,0>0,0 1,0>1,0 unplaced')
    await dialog.close()
    await dialog.openEdit('Outdoor')
    expect([dialog.layout(), dialog.unplaced()]).toEqual([['0,0'], ['1,0']])
    await dialog.resize('W', '2')
    expect([dialog.layout(), dialog.unplaced()]).toEqual([['0,0 | 1,0'], []])
  })

  it('shows and saves a new empty group across edits', async () => {
    const { dialog, savedGroups, savedGroup, api } = await openEdit()
    await dialog.click('New group')
    expect(dialog.hasText('1x1 · 0 tiles')).toBe(true)
    expect(savedGroups()).toEqual([
      'Ground floor 2x1: 0,0>0,0 1,0>1,0',
      'Walls wall 1x1: 2,0>0,0',
      'Objects object 1x1: 3,0>0,0',
      'Group 4 floor 1x1:',
    ])
    expect(dialog.hasText('Group 4')).toBe(true)
    expect(dialog.value('Name')).toBe('Group 4')

    const id = api.requests<Array<{ id: string }>>(PUT_GROUPS)[0][3].id
    await dialog.resize('H', '2')
    expect(savedGroup(id)).toMatchObject({ name: 'Group 4', metadata: { height: 2 }, tileRefs: [] })
  })

  it('deletes a group and selects the first one', async () => {
    const { dialog, savedGroups } = await openEdit()
    await dialog.selectGroup('Walls')
    await dialog.click('Delete group')
    expect(savedGroups()).toEqual(['Ground floor 2x1: 0,0>0,0 1,0>1,0', 'Objects object 1x1: 3,0>0,0'])
    expect(dialog.hasText('Walls')).toBe(false)
    expect(dialog.value('Name')).toBe('Ground')
  })

  it('renames, retypes and deletes a group with the name "Objects" like any other', async () => {
    const { dialog, savedGroup, savedGroups } = await openEdit()
    await dialog.selectGroup('Objects')
    await dialog.type('Name', 'Trees')
    expect(savedGroup('objects')).toMatchObject({ name: 'Trees', type: 'object' })
    await dialog.choose('Type', 'Floor')
    expect(savedGroup('objects')).toMatchObject({ name: 'Trees', type: 'floor' })
    await dialog.click('Delete group')
    expect(savedGroups()).toEqual(['Ground floor 2x1: 0,0>0,0 1,0>1,0', 'Walls wall 1x1: 2,0>0,0'])
  })

  it('keeps the names and IDs of the groups when the type of the tileset changes and changes back', async () => {
    const { api, dialog } = await openEdit()
    const saved = () => api.requests<Array<{ id: string; name: string }>>(PUT_GROUPS).at(-1)!.map(({ id, name }) => `${id} ${name}`)
    await dialog.choose('Tileset type', 'Object')
    await dialog.resize('H', '2')
    await dialog.choose('Tileset type', 'Background')
    await dialog.resize('H', '3')
    expect(saved()).toEqual(['ground Ground', 'walls Walls', 'objects Objects'])
    expect(dialog.value('Type')).toBe('Object')
  })

  it('deletes the last group', async () => {
    const { dialog, savedGroups } = await openEdit({ outdoorGroups: [makeTileGroup('ground', 'Ground', 'floor', 1, 1, ['0,0'])] })
    await dialog.click('Delete group')
    expect(savedGroups()).toEqual([])
    expect(dialog.hasText('Tiles are arranged in groups. Create the first one, or select tiles in a source image.')).toBe(true)
  })

  it('moves tiles, also onto each other', async () => {
    const { dialog, savedGroups } = await openEdit({ outdoorGroups: [makeTileGroup('ground', 'Ground', 'floor', 3, 1, ['0,0', '1,0'])] })
    await dialog.dragTile([0, 0], [2, 0])
    expect(savedGroups()).toEqual(['Ground floor 3x1: 0,0>2,0 1,0>1,0'])
    await dialog.dragTile([2, 0], [1, 0])
    expect(savedGroups()).toEqual(['Ground floor 3x1: 0,0>1,0 1,0>2,0'])
  })

  it('removes a tile from the group, but not from the tileset', async () => {
    const { api, dialog, savedGroups } = await openEdit()
    await dialog.removeTile([0, 0])
    expect(savedGroups()[0]).toBe('Ground floor 2x1: 1,0>1,0')
    expect(Object.keys(api.data.tilesets.find((tileset) => tileset.id === OUTDOOR_ID)!.tileMap!)).toEqual(['0,0', '1,0', '2,0', '3,0'])
  })

  it('shows the groups of a tileset without its own groups', async () => {
    const { dialog } = await openEdit({}, 'Terrain')
    expect(dialog.value('Name')).toBe('Imported')
    expect(dialog.hasText('3x1 · 3 tiles')).toBe(true)
  })
})
