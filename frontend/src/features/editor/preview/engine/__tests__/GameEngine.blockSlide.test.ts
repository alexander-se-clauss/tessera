// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { makeMap, makeObject, makeObjectType, withRules } from '../../../__tests__/harness/fixtures'
import { withTestRules } from './harness/createEngine'
import type { MapObject, MovementPattern, ObjectType, TileHitbox } from '../../../model/types'
import type { SpriteDefinition } from '../../../sprites/types/sprite'
import { GameEngine } from '../GameEngine'
import type { Direction } from '../PlayerEntity'

const TILE = 16
const FULL_TILE: TileHitbox = { offsetX: 0, offsetY: 0, width: TILE, height: TILE }
const sprite: SpriteDefinition = {
  id: '1', projectId: '1', name: 'Hero', imageUrl: '', blockedColors: [], actions: [], baseFrameWidth: 16, baseFrameHeight: 16,
  columns: 1, rows: 1, states: [], createdAt: '', updatedAt: '',
}

let stop = () => {}
afterEach(() => stop())

function solidType(id: string, spanX = 1, config: Partial<ObjectType['config']> = {}): ObjectType {
  const type = makeObjectType(id, id, 0, spanX)
  return { ...type, config: { ...type.config, defaultSolid: true, ...config } }
}

function block(id: string, x: number, y: number, pattern: MovementPattern | null, properties: Partial<MapObject['properties']> = {}, type = 'crate'): MapObject {
  const object = makeObject(id, type, x, y)
  return { ...object, properties: { ...object.properties, movement: pattern && { pattern }, ...properties } }
}

/** A running preview of a map with 6x3 tiles. The player is in the upper left corner. */
function setup(objects: MapObject[], { walls = [], tiles = [], pushDuration }: { walls?: Array<[number, number]>; tiles?: Array<[number, number]>; pushDuration?: number } = {}) {
  const canvas = { getContext: () => ({}) } as unknown as HTMLCanvasElement
  const map = makeMap(1, 'Test', { width: 6, height: 3, objects }, {
    collision: walls.map(([x, y]) => ({ x, y, tilesetId: null, tileIndex: 0 })),
    background: tiles.map(([x, y]) => ({ x, y, tilesetId: 1, tileIndex: 5 })),
  })
  const objectTypes = [
    solidType('crate'),
    solidType('wide', 2),
    makeObjectType('carpet', 'carpet', 0),
    solidType('button', 1, {
      isStateful: true,
      stateDefs: [
        { id: 'off', name: 'Off', sprite: { tileIndex: 0 }, collision: 'solid' },
        { id: 'on', name: 'On', sprite: { tileIndex: 1 }, collision: 'solid' },
      ],
      stateTransitions: withRules([{ id: 't', fromStateId: 'off', toStateId: 'on', condition: 'on_pushed' }]),
    }),
  ]
  const engine = new GameEngine(
    canvas, withTestRules(map, objectTypes), [], { tilesets: [], objectTypes, tileImages: new Map(), tileHitboxes: new Map([['1:5', FULL_TILE]]) },
    { authToken: null }, sprite, document.createElement('canvas'), { x: 0, y: 0 },
    { spriteId: 1, moveSpeed: 4, pushDuration, collisionBox: { offsetX: 0, offsetY: 0, width: TILE, height: TILE } },
  )
  stop = () => engine.stop()

  const find = (id: string) => engine['map'].objects.find((object) => object.id === id)!
  return {
    find,
    position: (id: string) => [find(id).x, find(id).y],
    /** Pushes with the player directly behind the upper left cell of the block. */
    push: (id: string, direction: Direction) => {
      const object = find(id)
      const span = direction === 'left' && object.objectTypeId === 'wide' ? 2 : 1
      const [x, y] = { right: [-1, 0], left: [span, 0], down: [0, -1], up: [0, 1] }[direction]
      engine['player'].setCollisionPosition((object.x + x) * TILE, (object.y + y) * TILE)
      return engine['tryPushBlock'](object, direction)
    },
    /** Destination and duration in seconds of the slide that is running. */
    slide: () => {
      const slide = engine['activeSlide']
      return slide && { id: slide.object.id, from: [slide.fromX, slide.fromY], to: [slide.toX, slide.toY], duration: slide.duration }
    },
    playerPosition: () => engine['player'].collisionBox.x,
    isSolid: (x: number, y: number) => engine['objectCollision'].isSolid(x, y),
    advance: (seconds: number) => engine['update'](seconds),
  }
}

describe('push once', () => {
  it.each([
    ['left', [1, 1]],
    ['right', [3, 1]],
    ['up', [2, 0]],
    ['down', [2, 2]],
  ] as const)('slides one tile %s', (direction, to) => {
    const { push, slide } = setup([block('a', 2, 1, 'push_once')])
    expect(push('a', direction)).toBe(true)
    expect(slide()).toEqual({ id: 'a', from: [2, 1], to, duration: 0.15 })
  })

  it('cannot be pushed again after it arrived', () => {
    const { push, advance, position, find, slide } = setup([block('a', 2, 1, 'push_once')])
    push('a', 'right')
    advance(0.15)
    expect(position('a')).toEqual([3, 1])
    expect(find('a').properties.movement).toBeNull()
    expect(push('a', 'right')).toBe(false)
    expect(slide()).toBeNull()
  })
})

describe('push until blocked', () => {
  it('slides to the border and takes 0.15 s per tile', () => {
    const { push, slide } = setup([block('a', 1, 1, 'push_infinite')])
    expect(push('a', 'right')).toBe(true)
    expect(slide()).toMatchObject({ to: [5, 1], duration: 4 * 0.15 })
  })

  it('takes the push duration of the project per tile, and brings the player along', () => {
    const { push, slide, advance, position, playerPosition } = setup([block('a', 1, 1, 'push_infinite')], { pushDuration: 0.5 })
    push('a', 'right')
    expect(slide()).toMatchObject({ to: [5, 1], duration: 4 * 0.5 })
    advance(1)
    expect(slide()).not.toBeNull()
    expect(playerPosition()).toBeCloseTo(2 * TILE)
    advance(1)
    expect(position('a')).toEqual([5, 1])
    expect(playerPosition()).toBeCloseTo(4 * TILE)
  })

  it('can be pushed again after it arrived', () => {
    const { push, advance, position, slide } = setup([block('a', 1, 1, 'push_infinite')])
    push('a', 'right')
    advance(1)
    expect(position('a')).toEqual([5, 1])
    expect(push('a', 'left')).toBe(true)
    expect(slide()).toMatchObject({ from: [5, 1], to: [0, 1] })
  })

  it.each([
    ['a cell of the collision layer', [], { walls: [[4, 1]] }],
    ['a tile with a hitbox', [], { tiles: [[4, 1]] }],
    ['a solid object', [block('b', 4, 1, null)], {}],
    ['the second cell of a wide object', [block('b', 4, 1, null, {}, 'wide')], {}],
  ] as Array<[string, MapObject[], Parameters<typeof setup>[1]]>)('stops before %s', (_name, objects, obstacles) => {
    const { push, slide } = setup([block('a', 1, 1, 'push_infinite'), ...objects], obstacles)
    push('a', 'right')
    expect(slide()).toMatchObject({ to: [3, 1] })
  })

  it.each([
    ['not solid', block('b', 4, 1, null, {}, 'carpet')],
    ['invisible', block('b', 4, 1, null, { visible: false })],
    ['of an unknown type', block('b', 4, 1, null, {}, 'missing')],
  ])('slides over an object that is %s', (_name, object) => {
    const { push, slide } = setup([block('a', 1, 1, 'push_infinite'), object])
    push('a', 'right')
    expect(slide()).toMatchObject({ to: [5, 1] })
  })
})

describe.each(['push_once', 'push_infinite'] as const)('rejections of %s', (pattern) => {
  it.each([['left', 0, 1], ['right', 5, 1], ['up', 2, 0], ['down', 2, 2]] as const)('does not leave the map to the %s', (direction, x, y) => {
    const { push, slide } = setup([block('a', x, y, pattern)])
    expect(push('a', direction)).toBe(false)
    expect(slide()).toBeNull()
  })

  it('needs a free cell next to it', () => {
    const { push, slide } = setup([block('a', 2, 1, pattern), block('b', 3, 1, null)], { walls: [[1, 1]], tiles: [[2, 0]] })
    expect([push('a', 'right'), push('a', 'left'), push('a', 'up')]).toEqual([false, false, false])
    expect(slide()).toBeNull()
  })

  it('does not start while another block slides', () => {
    const { push, slide } = setup([block('a', 1, 1, pattern), block('b', 1, 2, pattern)])
    push('a', 'right')
    const before = slide()
    expect(push('b', 'right')).toBe(false)
    expect(slide()).toEqual(before)
  })

  it.each(['up', 'down', 'left', 'right'] as const)('only moves in the allowed push directions: %s', (allowed) => {
    const pushDirections = { up: false, down: false, left: false, right: false, [allowed]: true }
    for (const direction of ['up', 'down', 'left', 'right'] as const) {
      expect(setup([block('a', 2, 1, pattern, { pushDirections })]).push('a', direction)).toBe(direction === allowed)
      expect(setup([block('a', 2, 1, pattern)]).push('a', direction)).toBe(true)
    }
  })

  it('checks all cells of a wide block, which does not block itself', () => {
    const wide = [block('a', 1, 1, pattern, {}, 'wide')]
    expect(setup(wide).push('a', 'right')).toBe(true)
    expect(setup(wide, { walls: [[3, 1]] }).push('a', 'right')).toBe(false)
    expect(setup([block('a', 4, 1, pattern, {}, 'wide')]).push('a', 'right')).toBe(false)
  })
})

it.each([null, 'patrol', 'bounce'] as const)('does not push an object with the movement %s', (pattern) => {
  const { push, slide } = setup([block('a', 2, 1, pattern)])
  expect(push('a', 'right')).toBe(false)
  expect(slide()).toBeNull()
})

describe('during and after the slide', () => {
  it('keeps the old cell until the duration is over', () => {
    const { push, advance, position, isSolid, slide } = setup([block('a', 1, 1, 'push_infinite')])
    push('a', 'right')
    advance(0.59)
    expect(position('a')).toEqual([1, 1])
    expect([isSolid(1, 1), isSolid(5, 1)]).toEqual([true, false])
    advance(0.02)
    expect(slide()).toBeNull()
    expect(position('a')).toEqual([5, 1])
    expect([isSolid(1, 1), isSolid(5, 1)]).toEqual([false, true])
  })

  it('changes the state and fires the trigger at the end', () => {
    const { push, advance, find } = setup([
      block('a', 2, 1, 'push_once', { emitter: { triggerId: 'open', condition: 'on_pushed' } }, 'button'),
      block('b', 5, 2, null, { listener: { triggerId: 'open', targetStateId: 'on' } }, 'button'),
    ])
    push('a', 'right')
    expect(find('a').properties.currentState).toBeNull()
    expect(find('b').properties.currentState).toBeNull()
    advance(0.15)
    expect(find('a').properties.currentState).toBe('on')
    expect(find('b').properties.currentState).toBe('on')
  })

  it('starts when the player walks against the block', () => {
    const { advance, slide } = setup([block('a', 1, 0, 'push_once')])
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' }))
    advance(0.05)
    expect(slide()).toMatchObject({ id: 'a', to: [2, 0] })
  })
})
