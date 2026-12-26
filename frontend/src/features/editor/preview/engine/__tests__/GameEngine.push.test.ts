// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import { makeFrame, makeState } from '../../../__tests__/harness/spriteDialog'
import type { MovementPattern } from '../../../model/types'
import type { Direction } from '../PlayerEntity'
import { createEngine, TILE } from './harness/createEngine'

const KEYS: Record<Direction, string> = { up: 'w', down: 's', left: 'a', right: 'd' }
const DIRECTIONS = Object.keys(KEYS) as Direction[]
const NAMES = ['idle', ...['walk', 'push'].flatMap((base) => DIRECTIONS.map((direction) => `${base}_${direction}`))]
/** Two frames of 150 ms. Each state has its own row on the sheet. */
const STATES = NAMES.map((name, row) => makeState(name, [makeFrame(0, row * TILE), makeFrame(TILE, row * TILE)]))
const without = (base: string) => STATES.filter(({ name }) => !name.startsWith(base))

type Around = 'movable' | 'immovable' | 'wall' | 'tile' | 'nothing'
const PATTERNS: Partial<Record<Around, MovementPattern | null>> = { movable: 'push_once', immovable: null }

/** The player stands in the middle of a map with 7x7 tiles. There is an obstacle on each side, one tile away. */
function setup(around: Around, states = STATES) {
  const cells = [[3, 1], [3, 5], [1, 3], [5, 3]] as const
  const type = makeObjectType('crate', 'Crate', 0)
  const pattern = PATTERNS[around]
  const objects = pattern === undefined ? [] : cells.map(([x, y]) => {
    const object = makeObject(`${x},${y}`, 'crate', x, y)
    return { ...object, properties: { ...object.properties, movement: pattern && { pattern } } }
  })
  const tiles = cells.map(([x, y]) => ({ x, y, tilesetId: 1, tileIndex: 0 }))
  const game = createEngine({
    map: makeMap(1, 'Test', { width: 7, height: 7, objects }, { collision: around === 'wall' ? tiles : [], background: around === 'tile' ? tiles : [] }),
    objectTypes: [{ ...type, config: { ...type.config, defaultSolid: true } }],
    hitboxes: new Map([['1:0', { offsetX: 0, offsetY: 0, width: TILE, height: TILE }]]),
    spawn: { x: 3, y: 3 }, states,
  })
  const drawImage = vi.spyOn(game.engine['ctx'], 'drawImage')
  /** The drawn state and frame, e.g. "push_left 2". */
  const shown = () => {
    drawImage.mockClear()
    game.engine['render']()
    const [, x, y] = drawImage.mock.calls.find(([image]) => (image as unknown as { name: string }).name === 'player') as unknown as number[]
    return `${NAMES[y / TILE]} ${x / TILE + 1}`
  }
  /** The states that are drawn within the time. */
  const during = (seconds: number) => {
    const seen = new Set<string>()
    for (let time = 0; time < seconds; time += 0.02) {
      game.advance(0.02)
      seen.add(shown())
    }
    return [...seen]
  }
  return { ...game, shown, during, isSliding: () => game.engine['activeSlide'] !== null }
}

describe.each(DIRECTIONS)('TESS-398: pushing %s', (direction) => {
  const loop = [`push_${direction} 1`, `push_${direction} 2`]

  it.each(['movable', 'immovable', 'wall', 'tile'] as const)('plays the push animation in a loop: %s', (around) => {
    const { press, advance, during } = setup(around)
    press(KEYS[direction])
    advance(0.1)
    expect(during(0.04).every((name) => name.startsWith(`walk_${direction}`))).toBe(true)
    advance(0.2)
    expect(during(0.6).filter((name) => name.startsWith('push')).sort()).toEqual(loop)
  })

  it('stands on the first walk frame after the key is released', () => {
    const { press, release, advance, during, player } = setup('wall')
    press(KEYS[direction])
    advance(0.5)
    release(KEYS[direction])
    expect(during(0.5)).toEqual([`walk_${direction} 1`])
    expect(player.direction).toBe(direction)
  })
})

it('keeps the push animation until the slide is over, also when the key is released', () => {
  const { press, release, advance, isSliding, shown } = setup('movable')
  press('d')
  while (!isSliding()) advance(0.02)
  release('d')
  const seen = new Set<string>()
  while (isSliding()) {
    seen.add(shown())
    advance(0.02)
  }
  expect([...seen].every((name) => name.startsWith('push_right'))).toBe(true)
  advance(0.02)
  expect(shown()).toBe('walk_right 1')
})

it('ends the push animation at once when the player walks away', () => {
  const { press, release, advance, shown } = setup('wall')
  press('d')
  advance(0.5)
  expect(shown()).toMatch('push_right')
  release('d')
  press('a')
  advance(0.02)
  expect(shown()).toBe('walk_left 1')
})

it('does not switch to walking while the length of the ticks changes', () => {
  const { engine, press, advance, shown } = setup('wall')
  press('d')
  advance(0.5)
  const seen = [0.012, 0.007, 0.004, 0.003, 0.002, 0.016, 0.001].map((dt) => {
    engine['update'](dt)
    return shown()
  })
  expect(seen.filter((name) => !name.startsWith('push_right'))).toEqual([])
})

it('walks and stands as before without push states', () => {
  const { press, release, advance, during, shown } = setup('wall', without('push'))
  press('d')
  advance(0.3)
  expect(during(0.6).sort()).toEqual(['walk_right 1', 'walk_right 2'])
  const last = shown()
  release('d')
  expect(during(0.5)).toEqual([last])
})

it('plays the idle animation after a push without a walk state', () => {
  const { press, release, advance, during } = setup('wall', without('walk'))
  press('d')
  advance(0.5)
  release('d')
  expect(during(0.4)).toEqual(['idle 1', 'idle 2'])
})

it('shows walking, not pushing, at the border of the map', () => {
  const { press, advance, during } = setup('nothing')
  press('d')
  advance(1)
  expect(during(0.4).every((name) => name.startsWith('walk_right'))).toBe(true)
})
