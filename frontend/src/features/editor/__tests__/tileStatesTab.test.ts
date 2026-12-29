// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { openTile, OUTDOOR_ID, PUT_GROUPS, UNKNOWN_SOURCE, type TileUpload } from './harness/tilesetDialog'

describe('object states', () => {
  const CLOSED = { id: 'closed', name: 'Closed', sprite: { tileIndex: 3, x: 0, y: 0 }, collision: 'solid' }
  const OPEN = { id: 'open', name: 'Open', sprite: { tileIndex: 0, x: 0, y: 0 }, collision: 'passable' }
  const TRANSITION = { id: 'unlock', fromStateId: 'closed', toStateId: 'open' }
  const openStates = (states: Record<string, unknown> = { isStateful: true, stateDefs: [CLOSED, OPEN], stateTransitions: [TRANSITION] }) => (
    openTile({ group: 'Objects', tab: 'States', states })
  )

  it('starts with a default state when states are turned on', async () => {
    const { dialog, savedSettings } = await openStates({})
    expect(dialog.states()).toEqual([])
    await dialog.toggleStateful()
    expect(dialog.states()).toEqual(['Default 3,0 Solid'])
    expect(dialog.hasText('No transitions defined.')).toBe(true)
    expect(dialog.canAddTransition()).toBe(false)
    expect(savedSettings('objects', 4)).toMatchObject({
      isStateful: true,
      stateDefs: [{ id: expect.stringMatching(/^state-/), name: 'Default', sprite: { tileIndex: 3, x: 0, y: 0 }, collision: 'solid' }],
    })
  })

  it('keeps the states when they are turned off', async () => {
    const { dialog, savedSettings } = await openStates()
    await dialog.toggleStateful()
    expect(dialog.states()).toEqual([])
    expect(savedSettings('objects', 4)).toMatchObject({ isStateful: false, stateDefs: [CLOSED, OPEN] })
  })

  it('belong to one tile of the group', async () => {
    const { dialog, savedSettings } = await openStates()
    await dialog.resize('W', '2')
    await dialog.clickSource([32, 0])
    await dialog.addSelected()
    await dialog.selectTile([1, 0])
    await dialog.openTab('States')
    expect(dialog.states()).toEqual([])
    await dialog.toggleStateful()
    await dialog.typeInState(1, 'name', 'Lit')
    expect(dialog.states()).toHaveLength(1)
    await dialog.selectTile([0, 0])
    await dialog.openTab('States')
    expect(dialog.states()).toEqual(['Closed 3,0 Solid', 'Open 0,0 Passable'])
    expect(savedSettings('objects', 4)).toMatchObject({ stateDefs: [CLOSED, OPEN], stateTransitions: [TRANSITION] })
  })

  it('keeps the input and shows the message when a used state cannot be removed', async () => {
    const { api, dialog } = await openStates()
    const message = 'Removed states of object type "Gate" are still used on these maps: Cave. Choose another state for these objects first.'
    api.when(PUT_GROUPS, { status: 409, body: { message } })
    await dialog.click('Delete state')
    expect(dialog.hasText(`Could not save the tileset. ${message}`)).toBe(true)
    expect(dialog.states()).toEqual(['Closed 3,0 Solid'])
  })

  it('adds a state without a sprite', async () => {
    const { dialog, savedSettings } = await openStates()
    await dialog.addState()
    expect(dialog.states()).toEqual(['Closed 3,0 Solid', 'Open 0,0 Passable', 'State 3 - Solid'])
    expect(savedSettings('objects', 4)?.stateDefs).toEqual([CLOSED, OPEN, { id: expect.any(String), name: 'State 3', sprite: { tileIndex: -1, x: 0, y: 0 }, collision: 'solid' }])
  })

  it('makes the object absent in a state and brings its sprite back', async () => {
    const { dialog, savedSettings } = await openStates()
    await dialog.pickStateSprite(2)
    await dialog.toggleAbsent(2)
    expect(dialog.states()).toEqual(['Closed 3,0 Solid', 'Open absent'])
    expect(dialog.hasText('Cancel (Esc)')).toBe(false)
    expect(savedSettings('objects', 4)?.stateDefs).toEqual([CLOSED, { ...OPEN, absent: true }])
    await dialog.toggleAbsent(2)
    expect(savedSettings('objects', 4)?.stateDefs).toEqual([CLOSED, OPEN])
    expect(dialog.states()[1]).toBe('Open 0,0 Passable')
  })

  it('changes the name and the collision of a state', async () => {
    const { dialog, savedSettings } = await openStates()
    await dialog.typeInState(2, 'name', 'Ajar')
    await dialog.chooseStateCollision(2, 'Solid')
    expect(savedSettings('objects', 4)?.stateDefs).toEqual([CLOSED, { ...OPEN, name: 'Ajar', collision: 'solid' }])
    expect(dialog.states()[1]).toBe('Ajar 0,0 Solid')
    expect(dialog.hasText(UNKNOWN_SOURCE)).toBe(true)
  })

  it('moves a state sprite on its source image, also after reopening', async () => {
    const { api, dialog } = await openStates()
    await dialog.pickStateSprite(2)
    await dialog.clickSource([32, 0])
    expect(dialog.states()[1]).toBe('Open 4,0 @32,0 Passable')
    await dialog.typeInState(2, 'x', '30')
    expect(dialog.states()[1]).toBe('Open tiles.png@30,0 @30,0 Passable')

    await dialog.close()
    await dialog.openEdit('Outdoor')
    await dialog.selectGroup('Objects')
    await dialog.selectTile([0, 0])
    await dialog.openTab('States')
    expect(dialog.states()[1]).toBe('Open 4,0 @30,0 Passable')
    await dialog.typeInState(2, 'y', '7')
    expect(api.requests<TileUpload>(`PUT /api/tilesets/${OUTDOOR_ID}/tiles/4/0`).map(({ tile }) => tile.source)).toMatchObject([{ x: 30, y: 0 }, { x: 30, y: 7 }])
  })

  const addSprite = `POST /api/tilesets/${OUTDOOR_ID}/tiles`

  it('saves the allocated sprite slot in a sparse sheet and shows it after reopening', async () => {
    const { api, changes, dialog, savedSettings } = await openTile({
      group: 'Objects', tab: 'States', sparse: true, states: { isStateful: true, stateDefs: [CLOSED, OPEN] },
    })
    const sheet = api.data.tilesets.find((tileset) => tileset.id === OUTDOOR_ID)!
    await dialog.pickStateSprite(2)
    await dialog.clickSource([48, 0])
    expect(changes()).toEqual([addSprite, PUT_GROUPS])
    expect(api.requests(addSprite)).toMatchObject([{ tiles: [{ source: { imageId: api.data.sourceImages[0].id, x: 48, y: 0 }, width: 16, height: 16 }] }])
    expect(sheet.tileMap).toHaveProperty('1,0')
    expect(savedSettings('objects', 4)?.stateDefs).toEqual([CLOSED, { ...OPEN, sprite: { tileIndex: 1, x: 0, y: 0 } }])
    await dialog.close()
    await dialog.openImport('Outdoor')
    await dialog.selectGroup('Objects')
    await dialog.selectTile([0, 0])
    await dialog.openTab('States')
    expect(dialog.states()[1]).toBe('Open 1,0 @48,0 Passable')
  })

  it('keeps the previous sprite and reports a failed upload', async () => {
    const { api, changes, dialog } = await openStates()
    api.when(addSprite, { status: 500 })
    await dialog.pickStateSprite(2)
    await dialog.clickSource([48, 0])
    expect(changes()).toEqual([addSprite])
    expect(dialog.error()).toBeTruthy()
    expect(dialog.states()[1]).toBe('Open 0,0 Passable')
  })

  it('deletes a state with its transitions, but not the default state', async () => {
    const { changes, dialog, savedSettings } = await openStates()
    await dialog.click('Delete state')
    expect(dialog.states()).toEqual(['Closed 3,0 Solid'])
    expect(savedSettings('objects', 4)).toMatchObject({ stateDefs: [CLOSED], stateTransitions: [] })
    expect(changes()).toEqual([PUT_GROUPS])
    expect(() => dialog.isEnabled('Delete state')).toThrow('Not found')
  })

  it('TESS-485: gives a transition an own sound, and the one of the project again', async () => {
    const { dialog, savedSettings } = await openStates()
    await dialog.choose('Sound', 'Off')
    expect(savedSettings('objects', 4)?.stateTransitions).toEqual([{ ...TRANSITION, sound: 'off' }])
    await dialog.choose('Sound', 'Project default')
    expect(savedSettings('objects', 4)?.stateTransitions).toEqual([TRANSITION])
  })

  it('adds, changes and deletes transitions', async () => {
    const { dialog, savedSettings } = await openStates()
    expect(['From', 'To'].map((label) => dialog.value(label))).toEqual(['Closed', 'Open'])
    // What starts a transition is set for each placed object.
    expect(['Condition', 'Required item', 'Item ID', 'Use up'].filter(dialog.hasText)).toEqual([])
    await dialog.addTransition()
    await dialog.choose('From', 'Open', 1)
    await dialog.choose('To', 'Closed', 1)
    expect(savedSettings('objects', 4)?.stateTransitions).toEqual([
      TRANSITION,
      { id: expect.stringMatching(/^tr-/), fromStateId: 'open', toStateId: 'closed' },
    ])
    await dialog.deleteTransition(1)
    expect(savedSettings('objects', 4)?.stateTransitions).toMatchObject([{ fromStateId: 'open' }])
  })
})
