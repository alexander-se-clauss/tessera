import { expect, it } from 'vitest'
import { makeFrame, makeState } from '../../__tests__/harness/spriteDialog'
import type { SpriteState } from '../sprite'
import { dieFrames } from '../spriteAnimation'

const plain: SpriteState = { ...makeState('puff', [makeFrame(0, 0), makeFrame(16, 0)]), tag: 'die' }
const left = makeState('die_left', [makeFrame(32, 0)])
const right: SpriteState = { ...makeState('die_right', []), mirrorOf: left.id }
const shown = (states: SpriteState[], facing: 'left' | 'right' | 'up') => dieFrames({ states, baseFrameWidth: 16, baseFrameHeight: 16 }, facing).map(({ frame, mirrorX }) => `${frame.pixelX}${mirrorX ? ' mirrored' : ''}`)

it('uses the state with the tag "die", whatever its name is', () => {
  expect(shown([makeState('idle', [makeFrame(48, 0)]), plain], 'up')).toEqual(['0', '16'])
})

it('prefers the state of the direction, also a mirrored one', () => {
  expect(shown([plain, left, right], 'left')).toEqual(['32'])
  expect(shown([plain, left, right], 'right')).toEqual(['32 mirrored'])
  expect(shown([plain, left, right], 'up')).toEqual(['0', '16'])
})

it('has no frames without such a state', () => {
  expect(shown([makeState('idle', [makeFrame(0, 0)]), { ...plain, frames: [] }, { ...makeState('die', [makeFrame(0, 0)]), tag: 'custom' }], 'up')).toEqual([])
})
