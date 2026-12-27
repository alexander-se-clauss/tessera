import { describe, expect, it } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { Rect } from '../../../model/itemActions'
import type { Facing } from '../../../model/spriteActions'
import type { ObjectType } from '../../../model/types'
import { resolveReach } from '../actionReach'
import { CollisionMap } from '../CollisionMap'

const TYPES = new Map<string, ObjectType>([
  ['grass', makeObjectType('grass', 'Grass', 0)],
  ['wide', makeObjectType('wide', 'Wide', 0, 2)],
  ['rock', { ...makeObjectType('rock', 'Rock', 0) }],
])
TYPES.get('rock')!.config = { ...TYPES.get('rock')!.config, defaultSolid: true }

type Cell = [x: number, y: number]
/** The actor fills the cell 4,4 of a map with 9x9 cells of 16 px. */
function reach(facing: Facing, area: Rect, { objects = {}, walls = [], box = { x: 64, y: 64, width: 16, height: 16 }, ground = box, id = null }: {
  objects?: Record<string, [type: string, ...cell: Cell]>
  walls?: Cell[]
  box?: Rect
  /** By default, the whole box. */
  ground?: Rect
  id?: string | null
}) {
  const map = makeMap(1, 'Test', { width: 9, height: 9, objects: Object.entries(objects).map(([name, [type, x, y]]) => makeObject(name, type, x, y)) }, {
    collision: walls.map(([x, y]) => ({ x, y, tilesetId: null, tileIndex: 0 })),
  })
  const result = resolveReach({ id, box, ground, facing }, area, { map, objectTypes: TYPES, collision: new CollisionMap(map, new Map()) })
  return { ...result, names: result.objects.map(({ target }) => target.id) }
}
const rect = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height })

/** An area of 24x4 px in front of the actor, and the cells one and two steps away. */
const DIRECTIONS: Array<[Facing, Rect, near: Cell, far: Cell, behind: Cell]> = [
  ['right', rect(80, 70, 24, 4), [5, 4], [6, 4], [3, 4]],
  ['left', rect(40, 70, 24, 4), [3, 4], [2, 4], [5, 4]],
  ['down', rect(70, 80, 4, 24), [4, 5], [4, 6], [4, 3]],
  ['up', rect(70, 40, 4, 24), [4, 3], [4, 2], [4, 5]],
]

describe.each(DIRECTIONS)('facing %s', (facing, area, near, far, behind) => {
  it('reaches the nearest object first, and nothing behind the actor', () => {
    expect(reach(facing, area, { objects: { back: ['grass', ...behind], second: ['grass', ...far], first: ['grass', ...near] } }).names).toEqual(['first', 'second'])
  })

  it('reaches a solid object, but nothing behind it', () => {
    const { names, objects, open, covered } = reach(facing, area, { objects: { second: ['grass', ...far], first: ['rock', ...near] } })
    expect([names, objects[0].isSolid, open, covered]).toEqual([['first'], true, [], [area]])
  })

  it('ends at a wall', () => {
    const { names, terrain, open, covered } = reach(facing, area, { walls: [far], objects: { first: ['grass', ...near] } })
    expect(names).toEqual(['first'])
    const isHorizontal = facing === 'left' || facing === 'right'
    expect(open.map(({ width, height }) => [width, height])).toEqual([isHorizontal ? [16, 4] : [4, 16]])
    expect(covered.map(({ width, height }) => [width, height])).toEqual([isHorizontal ? [8, 4] : [4, 8]])
    expect(terrain).toEqual({ right: { x: 96, y: 72 }, left: { x: 48, y: 72 }, down: { x: 72, y: 96 }, up: { x: 72, y: 48 } }[facing])
  })

  it('does not jump over a wall when the area starts behind it', () => {
    const farArea = { right: rect(98, 70, 10, 4), left: rect(36, 70, 10, 4), down: rect(70, 98, 4, 10), up: rect(70, 36, 4, 10) }[facing]
    expect(reach(facing, farArea, { objects: { target: ['grass', ...far] } }).names).toEqual(['target'])
    expect(reach(facing, farArea, { walls: [near], objects: { target: ['grass', ...far] } })).toMatchObject({ names: [], terrain: null, open: [] })
  })
})

it('needs an overlap: an area that only touches the edge of an object does not reach it', () => {
  const objects = { side: ['grass', 5, 5], end: ['grass', 6, 4] } as const
  expect(reach('right', rect(80, 70, 16, 10), { objects: { ...objects } as never }).names).toEqual([])
  expect(reach('right', rect(80, 70, 17, 11), { objects: { ...objects } as never }).names).toEqual(['side', 'end'])
})

it('is covered only where the wall is', () => {
  const area = rect(80, 72, 32, 16)
  const { names, open, covered } = reach('right', area, { walls: [[5, 4]], objects: { hidden: ['grass', 6, 4], free: ['grass', 6, 5] } })
  expect(names).toEqual(['free'])
  expect([open, covered]).toEqual([[rect(80, 80, 32, 8)], [rect(80, 72, 32, 8)]])
})

it('reaches a passable object in the cell of a wall, for example a switch', () => {
  expect(reach('up', rect(70, 50, 4, 14), { walls: [[4, 3]], objects: { lever: ['grass', 4, 3], behind: ['grass', 4, 2] } }).names).toEqual(['lever'])
})

it('reaches a solid object also when the area starts inside of it', () => {
  expect(reach('right', rect(84, 70, 8, 4), { objects: { rock: ['rock', 5, 4] } })).toMatchObject({ names: ['rock'], objects: [{ point: { x: 84, y: 72 } }] })
})

it('is not covered by something solid that the actor stands in', () => {
  const objects = { closed: ['rock', 4, 4], target: ['grass', 5, 4] } as never
  expect(reach('right', rect(76, 70, 10, 4), { objects }).names).toEqual(['closed', 'target'])
})

it('is covered by a wall next to an actor who stands between two pixels', () => {
  const box = rect(64.5, 64, 16, 16)
  expect(reach('right', rect(90, 70, 20, 4), { box, walls: [[5, 4]], objects: { target: ['grass', 6, 4] } }).names).toEqual([])
})

it('ignores absent and unknown objects and the actor itself', () => {
  const objects = { self: ['grass', 5, 4], unknown: ['nothing', 5, 4], wide: ['wide', 5, 4] } as never
  expect(reach('right', rect(80, 70, 8, 4), { objects, id: 'self' }).names).toEqual(['wide'])
  const map = makeMap(1, 'Test', { width: 9, height: 9, objects: [makeObject('gone', 'open', 5, 4)] })
  const open = makeObjectType('open', 'Open door', 0)
  open.config = { ...open.config, isStateful: true, stateDefs: [{ id: 'o', name: 'open', frame: null, collision: 'solid', absent: true }] as never }
  const world = { map, objectTypes: new Map([['open', open]]), collision: new CollisionMap(map, new Map()) }
  expect(resolveReach({ id: null, box: rect(64, 64, 16, 16), ground: rect(64, 64, 16, 16), facing: 'right' }, rect(80, 70, 8, 4), world)).toMatchObject({ objects: [], covered: [] })
})

describe('TESS-443: a box that overlaps a wall in front of its ground', () => {
  // The actor stands in the cell 4,4. Its body reaches 6 px into the cell 4,3 above.
  const box = rect(66, 58, 12, 22)
  const ground = rect(66, 72, 12, 8)
  const objects = { target: ['grass', 4, 2] } as never

  it('does not strike through this wall', () => {
    const above = rect(66, 40, 12, 18)
    expect(reach('up', above, { box, ground, objects }).names).toEqual(['target'])
    expect(reach('up', above, { box, ground, objects, walls: [[4, 3]] })).toMatchObject({ names: [], open: [], covered: [above] })
  })

  it('does not strike through a thin wall behind the front edge of the body', () => {
    const map = makeMap(1, 'Test', { width: 9, height: 9, objects: [makeObject('target', 'grass', 4, 2)] }, { background: [{ x: 4, y: 3, tilesetId: 1, tileIndex: 0 }] })
    const collision = new CollisionMap(map, new Map([['1:0', { offsetX: 0, offsetY: 12, width: 16, height: 4 }]]))
    expect(resolveReach({ id: null, box, ground, facing: 'up' }, rect(66, 40, 12, 18), { map, objectTypes: TYPES, collision }).objects).toEqual([])
  })

  it('still strikes sideways along the path', () => {
    const { names } = reach('right', rect(78, 66, 10, 10), { box, ground, objects: { next: ['grass', 5, 4] } as never, walls: [[4, 3], [5, 3]] })
    expect(names).toEqual(['next'])
  })
})

it('ends at the border of the map', () => {
  const box = rect(128, 64, 16, 16)
  expect(reach('right', rect(140, 70, 20, 4), { box }).open).toEqual([rect(140, 70, 4, 4)])
  expect(reach('right', rect(144, 70, 20, 4), { box })).toMatchObject({ open: [], covered: [], terrain: null })
})

it('sorts by distance, then by the distance from the middle, then by the order on the map', () => {
  const objects = { below: ['grass', 5, 5], c: ['grass', 6, 4], b: ['grass', 5, 4], a: ['grass', 5, 4] } as never
  expect(reach('right', rect(80, 66, 30, 20), { objects }).names).toEqual(['b', 'a', 'below', 'c'])
})
