import { describe, expect, it } from 'vitest'
import type { SpriteFrame, SpriteState } from '../sprite'
import type { Facing } from '../spriteActions'
import { idlePose, resolveAnimation } from '../spriteAnimation'

const DIRECTIONS: Facing[] = ['up', 'down', 'left', 'right']

/** The row tells which state a frame belongs to. */
const frame = (row: number, col: number): SpriteFrame => ({ col, row, spanX: 1, spanY: 1, offsetX: 0, offsetY: 0, duration: 100 })
const state = (name: string, row: number): SpriteState => ({ id: name, name, tag: name.split('_')[0] as SpriteState['tag'], frames: [frame(row, 0), frame(row, 1)] })

const IDLE = state('idle', 0)
const WALK = DIRECTIONS.map((direction, index) => state(`walk_${direction}`, index + 1))
const IDLE_SIDES = DIRECTIONS.map((direction, index) => state(`idle_${direction}`, index + 5))

/** The state of the pose, e.g. "walk_left" or "walk_left mirrored". It is always the first frame. */
function pose(states: SpriteState[], facing: Facing) {
  const placed = idlePose({ states, baseFrameWidth: 16, baseFrameHeight: 16 }, facing)
  if (!placed) return null
  expect(placed.frame.col).toBe(0)
  const name = states.find(({ frames }) => frames.includes(placed.frame))!.name
  return placed.mirrorX ? `${name} mirrored` : name
}

describe('TESS-401: the pose of a step without its own pose', () => {
  it.each(DIRECTIONS)('is the idle state of the direction: %s', (facing) => {
    expect(pose([IDLE, ...WALK, ...IDLE_SIDES], facing)).toBe(`idle_${facing}`)
  })

  it.each([['up', 'walk_up'], ['down', 'idle'], ['left', 'walk_left'], ['right', 'walk_right']] as const)('without an idle state of the direction: %s is %s', (facing, expected) => {
    expect(pose([IDLE, ...WALK], facing)).toBe(expected)
  })

  it.each(DIRECTIONS)('is the walk state when the idle states have no frames: %s', (facing) => {
    const empty = [IDLE, ...IDLE_SIDES].map((idle) => ({ ...idle, frames: [] }))
    expect(pose([...empty, ...WALK], facing)).toBe(`walk_${facing}`)
  })

  it('counts a mirrored side as a state of the direction', () => {
    const right = (name: string): SpriteState => ({ ...state(`${name}_right`, 9), frames: [], mirrorOf: `${name}_left` })
    const walkLeft = state('walk_left', 3)
    expect(pose([IDLE, walkLeft, right('walk')], 'right')).toBe('walk_left mirrored')
    expect(pose([IDLE, walkLeft, right('walk'), state('idle_left', 7), right('idle')], 'right')).toBe('idle_left mirrored')
  })

  it.each(DIRECTIONS)('is the plain idle state without walk states: %s', (facing) => {
    expect(pose([IDLE], facing)).toBe('idle')
    expect(pose([IDLE, ...WALK.map((walk) => ({ ...walk, frames: [] }))], facing)).toBe('idle')
  })

  it('is the best other state, or nothing, when no state fits', () => {
    expect(pose([state('sit', 1), { ...state('rest', 2), tag: 'idle' }], 'left')).toBe('rest')
    expect(pose([], 'left')).toBeNull()
  })

  it.each(DIRECTIONS)('does not change the animation before the first movement: %s', (facing) => {
    expect(resolveAnimation({ states: [IDLE, ...WALK] }, facing, false)).toEqual({ name: 'idle', mirrorX: false })
  })
})
