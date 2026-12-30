import { expect, it } from 'vitest'
import { makeFrame, makeState } from '../../__tests__/harness/spriteDialog'
import { effectFrames } from '../visualEffects'

const states = [
  makeState('idle', [makeFrame(0, 0)]),
  makeState('puff_right', [makeFrame(16, 0), makeFrame(32, 0, { flipX: true }), makeFrame(48, 0, { flip: true })]),
  { ...makeState('puff_left', []), mirrorOf: 'state-puff_right' },
  makeState('puff_down', [makeFrame(16, 16), makeFrame(32, 16, { flipY: true })]),
  { ...makeState('puff_up', []), mirrorOf: 'state-puff_down' },
  makeState('empty', []),
  { ...makeState('lost', []), mirrorOf: 'gone' },
  { ...makeState('chain', []), mirrorOf: 'state-puff_left' },
  // Names do not decide.
  { ...makeState('idle', [makeFrame(64, 0)]), id: 'second' },
]
const shown = (stateId: string) => effectFrames({ states }, stateId).map(({ frame, x, y, mirrorX, mirrorY = false }) => [frame.pixelX, x, y, mirrorX, mirrorY])

it('TESS-522: takes exactly the state with the ID', () => {
  expect(shown('state-idle')).toEqual([[0, 0, 0, false, false]])
  expect(shown('second')).toEqual([[64, 0, 0, false, false]])
})

it('TESS-522: mirrors a linked state about its axis, and a flipped frame looks like the original then', () => {
  expect(shown('state-puff_right')).toEqual([[16, 0, 0, false, false], [32, 0, 0, true, false], [48, 0, 0, true, false]])
  expect(shown('state-puff_left')).toEqual([[16, 0, 0, true, false], [32, 0, 0, false, false], [48, 0, 0, false, false]])
  expect(shown('state-puff_down')).toEqual([[16, 0, 0, false, false], [32, 0, 0, false, true]])
  expect(shown('state-puff_up')).toEqual([[16, 0, 0, false, true], [32, 0, 0, false, false]])
})

it.each(['state-empty', 'state-lost', 'state-chain', 'unknown', 'idle', ''])('TESS-522: shows nothing instead of another state for "%s"', (stateId) => {
  expect(shown(stateId)).toEqual([])
})
