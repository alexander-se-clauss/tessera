import { expect, it } from 'vitest'
import type { SpriteFrame, SpriteState } from '../sprite'
import { idlePose, resolveAnimation } from '../spriteAnimation'
import { mirrorSource, shownFrames } from '../stateMirror'

const frame = (col: number, changes: Partial<SpriteFrame> = {}): SpriteFrame => ({ col, row: 0, spanX: 1, spanY: 1, offsetX: 0, offsetY: 0, duration: 100, ...changes })
const state = (name: string, frames: SpriteFrame[], mirrorOf?: string): SpriteState => ({ id: name, name, tag: 'custom', frames, ...(mirrorOf && { mirrorOf }) })

const LEFT = state('walk_left', [frame(0), frame(1, { flip: true })])
const RIGHT = state('walk_right', [], 'walk_left')
const IDLE = state('idle', [frame(5)])

it('shows the frames of the other side flipped, and own frames as they are', () => {
  expect(shownFrames([LEFT, RIGHT], RIGHT)).toEqual([frame(0, { flip: true }), frame(1)])
  expect(shownFrames([LEFT, RIGHT], LEFT)).toBe(LEFT.frames)
})

it.each([
  ['the source was deleted', [IDLE]],
  ['the source has no frames', [IDLE, { ...LEFT, frames: [] }]],
  ['the source is a link itself', [IDLE, state('walk_left', [], 'idle')]],
])('has a broken link when %s', (_case, others) => {
  const states = [...others, RIGHT]
  expect(mirrorSource(states, RIGHT)).toBeNull()
  expect(shownFrames(states, RIGHT)).toEqual([])
  // The game shows what it shows for a missing direction.
  expect(resolveAnimation({ states }, 'right', true)).toEqual(resolveAnimation({ states: others }, 'right', true))
})

it('draws a flipped frame mirrored, and a flipped frame of a mirrored side as it is', () => {
  const states = [state('idle_left', [frame(0, { flip: true })]), state('idle_right', [], 'idle_left')]
  expect(idlePose({ states }, 'left')).toMatchObject({ mirrorX: true })
  expect(idlePose({ states }, 'right')).toMatchObject({ mirrorX: false })
})

it('finds the source by its ID, whatever its name is', () => {
  const states = [IDLE, state('Hero Walk Left', [frame(3)]), state('walk_right', [], 'Hero Walk Left')]
  expect(resolveAnimation({ states }, 'right', true)).toEqual({ name: 'Hero Walk Left', mirrorX: true })
})
