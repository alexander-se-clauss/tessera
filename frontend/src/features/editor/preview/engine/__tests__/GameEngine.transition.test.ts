import { describe, expect, it } from 'vitest'
import { makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { LayerType, TileCell } from '../../../model/types'
import { createEngine, groupMap } from './harness/createEngine'

const VIEWPORT = { width: 10, height: 8 }
const IMAGES = { '1:0': 'grass', '1:1': 'leaves', '1:2': 'object layer', '20:0': 'crate' }
const cell = (x: number, y: number, tileIndex: number): TileCell => ({ x, y, tilesetId: 1, tileIndex })

describe('drawing order', () => {
  /** Grass, a crate, the player and leaves are in the same cell. The player walks from map 1 to map 2 in the east. */
  function setup() {
    const scene = (x: number) => ({
      objects: [makeObject(`crate-${x}`, 'crate', x, 0)],
      tiles: { background: [cell(x, 0, 0)], object: [cell(x, 0, 2)], foreground: [cell(x, 0, 1)] } satisfies Partial<Record<LayerType, TileCell[]>>,
    })
    const from = scene(9)
    const to = scene(0)
    const maps = [
      groupMap(1, 0, 0, { ...VIEWPORT, objects: from.objects }, from.tiles),
      groupMap(2, 1, 0, { ...VIEWPORT, objects: to.objects }, to.tiles),
    ]
    return createEngine({ map: maps[0], maps, spawn: { x: 9, y: 0 }, objectTypes: [makeObjectType('crate', 'crate', 0)], images: IMAGES })
  }

  it('keeps the foreground above objects and the player before, during and after the slide', async () => {
    const { drawn, press, advance, settle, mapId } = setup()
    const names = () => drawn().map(({ name }) => name)
    expect(names()).toEqual(['grass', 'crate', 'player', 'leaves'])

    press('d')
    advance(0.02)
    await settle()
    for (let time = 0; time < 0.3; time += 0.06) {
      expect(names()).toEqual(['grass', 'crate', 'grass', 'crate', 'player', 'leaves', 'leaves'])
      advance(0.06)
    }
    advance(0.02)
    expect(mapId()).toBe(2)
    expect(names()).toEqual(['grass', 'crate', 'player', 'leaves'])
  })
})
