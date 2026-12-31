import { expect, it } from 'vitest'
import type { SpriteFrame, SpriteState } from '../sprite'
import { missingWalkDirections, walkFrames } from '../spriteAnimation'

const frame = (col: number, flipX?: boolean): SpriteFrame => ({ col, row: 0, spanX: 1, spanY: 1, offsetX: 0, offsetY: 0, duration: 100, ...(flipX && { flipX }) })
const state = (name: string, frames: SpriteFrame[], mirrorOf?: string): SpriteState => ({ id: name, name, tag: name.startsWith('walk') ? 'walk' : 'idle', frames, ...(mirrorOf && { mirrorOf }) })
const shown = (states: SpriteState[], facing: Parameters<typeof walkFrames>[1]) => walkFrames({ states, baseFrameWidth: 16, baseFrameHeight: 16 }, facing).map(({ frame: { col }, mirrorX }) => [col, mirrorX])

it('shows the frames of a mirrored direction flipped', () => {
  const states = [state('walk_right', [frame(1), frame(2, true)]), state('walk_left', [], 'walk_right')]
  expect(shown(states, 'right')).toEqual([[1, false], [2, true]])
  expect(shown(states, 'left')).toEqual([[1, true], [2, false]])
  expect(missingWalkDirections({ states })).toEqual(['up', 'down'])
})

it('counts a direction without frames and a broken link as missing', () => {
  const states = [state('walk_up', []), state('walk_down', [frame(0)]), state('walk_right', []), state('walk_left', [], 'walk_right')]
  expect(missingWalkDirections({ states })).toEqual(['up', 'left', 'right'])
})

it('shows the idle animation for a missing direction', () => {
  expect(shown([state('idle', [frame(3)]), state('walk_down', [frame(0)])], 'up')).toEqual([[3, false]])
})
