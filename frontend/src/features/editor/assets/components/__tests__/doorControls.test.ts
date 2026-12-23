// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { stubCanvas } from '../../../__tests__/harness/canvasStub'
import { makeTileset, PROPS_ID, tileImageUrl } from '../../../__tests__/harness/fixtures'
import type { DoorStates, ObjectInstanceProperties } from '../../../model/types'
import { renderObjectInspector } from './objectInspectorHarness'

const DOOR = 'Interaction'
const NONE = { objectTypeId: '100', currentState: null, visible: null, movement: null, solidOverride: null, resetBehavior: 'never' }

type Options = NonNullable<Parameters<typeof renderObjectInspector>[0]>

const renderDoor = ({ properties, ...options }: Options = {}) => (
  renderObjectInspector({ ...options, properties: { interaction: { type: 'door' }, ...properties } })
)

const closedDoor = (tileIndex: number, tilesetId?: number | null): DoorStates => ({ closed: { sprite: { tilesetId, tileIndex }, collision: 'solid' } })

/** Tiles at (0,0), (1,0), (1,2) and (2,2) of a sheet with 4 columns. */
const composedTileset = (overrides: Parameters<typeof makeTileset>[3] = {}) => makeTileset(PROPS_ID, 'Props', 0, {
  columns: 4,
  rows: 3,
  tileMap: { '2,2': {}, '1,2': {}, '0,0': {}, '1,0': {} } as never,
  ...overrides,
})

describe('door', () => {
  it('is only offered as a type if the object already is a door', async () => {
    const door = await renderDoor()
    expect(await door.options(DOOR, 'Type')).toEqual(['None', 'Collect', 'Talk', 'Toggle state', 'Trigger', 'Door (legacy)'])
    await door.choose(DOOR, 'Type', 'Talk')
    expect(door.updated().interaction).toEqual({ type: 'talk' })
    expect(await door.options(DOOR, 'Type')).toEqual(['None', 'Collect', 'Talk', 'Toggle state', 'Trigger'])
  })

  it('keeps the door properties when the type changes', async () => {
    const properties: Partial<ObjectInstanceProperties> = {
      states: closedDoor(1), initialState: 'closed', trigger: { type: 'signal', signalId: 'bell' }, persistence: 'held',
    }
    const door = await renderDoor({ properties })
    await door.choose(DOOR, 'Type', 'None')
    expect(door.updated()).toEqual({ ...NONE, ...properties, interaction: null })
  })

  it('shows the defaults without saving them', async () => {
    const door = await renderDoor()
    expect(door.fields(DOOR)).toEqual(['Type', 'Closed sprite', 'Trigger', 'Required item', 'Consume'])
    expect(['Closed sprite', 'Trigger', 'Required item'].map((label) => door.value(DOOR, label))).toEqual(['0', 'key', 'small_key'])
    expect(door.isSwitchedOn(DOOR)).toBe(true)
    expect(door.onUpdate).not.toHaveBeenCalled()
  })
})

describe('door trigger', () => {
  it('changes the required item and keeps the key', async () => {
    const door = await renderDoor()
    await door.choose(DOOR, 'Required item', 'Boss key')
    expect(door.updated()).toEqual({ ...NONE, interaction: { type: 'door' }, trigger: { type: 'key', requiredItem: 'boss_key', consume: true } })
    await door.toggle(DOOR)
    expect(door.updated().trigger).toEqual({ type: 'key', requiredItem: 'boss_key', consume: false })
    expect(door.isSwitchedOn(DOOR)).toBe(false)
  })

  it.each([
    [{ type: 'key', requiredItem: '', consume: true }, 'small_key', true],
    [{ type: 'key', requiredItem: 'boss_key' }, 'boss_key', true],
    [{ type: 'key', requiredItem: 'boss_key', consume: false }, 'boss_key', false],
    [{}, 'small_key', true],
  ])('reads the saved trigger %j', async (trigger, requiredItem, consume) => {
    const door = await renderDoor({ properties: { trigger: trigger as ObjectInstanceProperties['trigger'] } })
    expect(door.value(DOOR, 'Required item')).toBe(requiredItem)
    expect(door.isSwitchedOn(DOOR)).toBe(consume)
  })

  it('changes to a signal, which cannot be edited', async () => {
    const door = await renderDoor()
    await door.choose(DOOR, 'Trigger', 'Signal')
    expect(door.updated()).toEqual({ ...NONE, interaction: { type: 'door' }, trigger: { type: 'signal', signalId: '' }, persistence: 'one_shot' })
    expect(door.fields(DOOR)).toEqual(['Type', 'Closed sprite', 'Trigger', 'Signal'])
    expect(door.isDisabled(DOOR, 'Signal')).toBe(true)
    expect(door.hasText('Signal triggers coming soon')).toBe(true)
  })

  it('shows a saved signal', async () => {
    const door = await renderDoor({ properties: { trigger: { type: 'signal', signalId: 'bell' } } })
    expect(door.value(DOOR, 'Signal')).toBe('bell')
  })
})

describe('door persistence', () => {
  it('can be held only with a signal', async () => {
    const door = await renderDoor()
    expect(door.isButtonDisabled(DOOR, 'Held')).toBe(true)
    await door.click(DOOR, 'Held')
    expect(door.onUpdate).not.toHaveBeenCalled()

    await door.choose(DOOR, 'Trigger', 'Signal')
    expect(door.isButtonDisabled(DOOR, 'Held')).toBe(false)
    await door.click(DOOR, 'Held')
    expect(door.updated().persistence).toBe('held')
    await door.click(DOOR, 'One shot')
    expect(door.updated().persistence).toBe('one_shot')
  })

  it('is reset to one shot when the trigger becomes a key, and kept for a signal', async () => {
    const door = await renderDoor({ properties: { trigger: { type: 'key', requiredItem: 'boss_key', consume: false }, persistence: 'held' } })
    await door.choose(DOOR, 'Trigger', 'Signal')
    expect(door.updated()).toMatchObject({ trigger: { type: 'signal', signalId: '' }, persistence: 'held' })
    await door.choose(DOOR, 'Trigger', 'Key')
    expect(door.updated()).toMatchObject({ trigger: { type: 'key', requiredItem: 'small_key', consume: true }, persistence: 'one_shot' })
  })
})

describe('closed sprite', () => {
  it('offers the tiles of an imported tileset', async () => {
    const door = await renderDoor()
    expect(await door.options(DOOR, 'Closed sprite')).toEqual(['Tile 0', 'Tile 1', 'Tile 2'])
  })

  it('offers the slots of a composed tileset by their index', async () => {
    const door = await renderDoor({ tilesets: [composedTileset()] })
    expect(await door.options(DOOR, 'Closed sprite')).toEqual(['Tile 0', 'Tile 1', 'Tile 9', 'Tile 10'])
  })

  it('offers every tile once if a tileset has both, and ignores invalid slots', async () => {
    const { tiles } = makeTileset(PROPS_ID, 'Props', 3)
    const tileset = composedTileset({ tiles, tileMap: { '1,2': {}, '1,0': {}, 'x,0': {} } as never })
    const door = await renderDoor({ tilesets: [tileset] })
    expect(await door.options(DOOR, 'Closed sprite')).toEqual(['Tile 0', 'Tile 1', 'Tile 2', 'Tile 9'])
  })

  it('saves the tile with the tileset of the object type', async () => {
    const door = await renderDoor()
    await door.choose(DOOR, 'Closed sprite', 'Tile 2')
    expect(door.updated()).toEqual({ ...NONE, interaction: { type: 'door' }, states: closedDoor(2, PROPS_ID) })
    expect(door.value(DOOR, 'Closed sprite')).toBe('2')
  })

  it('replaces a different tileset of the saved sprite', async () => {
    const door = await renderDoor({ properties: { states: closedDoor(1, 99) } })
    expect(door.value(DOOR, 'Closed sprite')).toBe('1')
    await door.choose(DOOR, 'Closed sprite', 'Tile 2')
    expect(door.updated().states).toEqual(closedDoor(2, PROPS_ID))
  })

  it('TESS-155: keeps the open state when the closed sprite changes', async () => {
    const states: DoorStates = { ...closedDoor(1, PROPS_ID), open: { sprite: { tilesetId: PROPS_ID, tileIndex: 2 }, collision: 'passable' } }
    const door = await renderDoor({ properties: { states, initialState: 'open' } })
    await door.choose(DOOR, 'Trigger', 'Signal')
    expect(door.updated().states).toEqual(states)
    await door.choose(DOOR, 'Closed sprite', 'Tile 0')
    expect(door.updated().states).toEqual({ ...states, ...closedDoor(0, PROPS_ID) })
    expect(door.updated().initialState).toBe('open')
  })

  it.each([undefined, null, Number.NaN, '1'])('uses the tile of the object type for the saved tile %s', async (tileIndex) => {
    const door = await renderDoor({
      properties: { states: closedDoor(tileIndex as number) },
      config: { visual: { tileIndex: 2, spanX: 1, spanY: 1 } },
    })
    expect(door.value(DOOR, 'Closed sprite')).toBe('2')
  })

  it('offers only the tile of the object type when the tileset is missing', async () => {
    const door = await renderDoor({ tilesets: [], config: { visual: { tileIndex: 7, spanX: 1, spanY: 1 } } })
    expect(await door.options(DOOR, 'Closed sprite')).toEqual(['Tile 7'])
    expect(door.hasText('?')).toBe(true)
  })
})

describe('preview of the closed sprite', () => {
  it('shows the image of an imported tile', async () => {
    const door = await renderDoor({ properties: { states: closedDoor(1) } })
    expect(door.section(DOOR).querySelector('img')?.getAttribute('src')).toBe(tileImageUrl(PROPS_ID, 1))
    expect(door.section(DOOR).querySelector('canvas')).toBeNull()
  })

  it('cuts the tile out of a composed tileset, also after a change', async () => {
    const canvas = stubCanvas()
    const door = await renderDoor({ properties: { states: closedDoor(9) }, tilesets: [composedTileset()] })
    const preview = door.section(DOOR).querySelector('canvas')!
    expect(canvas.drawnOn(preview)).toEqual([{ image: `/assets/${PROPS_ID}.png`, source: [16, 32, 16, 16], target: [0, 0, 32, 32] }])
    await door.choose(DOOR, 'Closed sprite', 'Tile 1')
    expect(canvas.sectionsOn(preview)).toBe(`/assets/${PROPS_ID}.png 16,0 16x16`)
  })

  it('shows a question mark for a slot without a tile', async () => {
    const door = await renderDoor({ properties: { states: closedDoor(5) }, tilesets: [composedTileset()] })
    expect(door.hasText('?')).toBe(true)
  })
})
