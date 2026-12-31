import { expect, it } from 'vitest'
import { makeFrame, makeSprite, makeState } from '../../__tests__/harness/spriteDialog'
import { effectCopy, effectFrames, effectOrigin } from '../visualEffects'

const states = [
  makeState('idle', [makeFrame(0, 0)]),
  makeState('puff_right', [makeFrame(16, 0), makeFrame(32, 0, { flipX: true }), makeFrame(48, 0, { flipX: false })]),
  { ...makeState('puff_left', []), mirrorOf: 'state-puff_right' },
  makeState('puff_down', [makeFrame(16, 16), makeFrame(32, 16, { flipY: true })]),
  { ...makeState('puff_up', []), mirrorOf: 'state-puff_down' },
  makeState('empty', []),
  { ...makeState('lost', []), mirrorOf: 'gone' },
  { ...makeState('chain', []), mirrorOf: 'state-puff_left' },
  // Names do not decide.
  { ...makeState('idle', [makeFrame(64, 0)]), id: 'second' },
]
const shown = (stateId: string) => effectFrames({ states, baseFrameWidth: 16, baseFrameHeight: 16 }, stateId).map(({ frame, x, y, mirrorX, mirrorY = false }) => [frame.pixelX, x, y, mirrorX, mirrorY])

it('TESS-522: takes exactly the state with the ID', () => {
  expect(shown('state-idle')).toEqual([[0, 0, 0, false, false]])
  expect(shown('second')).toEqual([[64, 0, 0, false, false]])
})

it('TESS-522: mirrors a linked state about its axis, and a flipped frame looks like the original then', () => {
  expect(shown('state-puff_right')).toEqual([[16, 0, 0, false, false], [32, 0, 0, true, false], [48, 0, 0, false, false]])
  expect(shown('state-puff_left')).toEqual([[16, 0, 0, true, false], [32, 0, 0, false, false], [48, 0, 0, true, false]])
  expect(shown('state-puff_down')).toEqual([[16, 0, 0, false, false], [32, 0, 0, false, true]])
  expect(shown('state-puff_up')).toEqual([[16, 0, 0, false, true], [32, 0, 0, false, false]])
})

it.each(['state-empty', 'state-lost', 'state-chain', 'unknown', 'idle', ''])('TESS-522: shows nothing instead of another state for "%s"', (stateId) => {
  expect(shown(stateId)).toEqual([])
})

it('TESS-524: the base frame is in the middle of the bounds, also if it is larger', () => {
  const origin = (width: number, height: number, baseFrameWidth: number, baseFrameHeight: number) => {
    const { x, y } = effectOrigin({ x: 32, y: 48, width, height }, { baseFrameWidth, baseFrameHeight })
    return [x, y]
  }
  expect(origin(16, 16, 16, 16)).toEqual([32, 48])
  expect(origin(16, 16, 32, 24)).toEqual([24, 44])
  expect(origin(32, 16, 16, 16)).toEqual([40, 48])
  // Whole pixels, so that the picture is not blurred.
  expect(origin(16, 16, 9, 9)).toEqual([36, 52])
})

it('TESS-528: an effect copy has the sheet and states of the character, but not its actions', () => {
  const hero = makeSprite(30, 'H'.repeat(118), states, { blockedColors: ['#ff00ff'], actions: [{ id: 'swing', name: 'Swing', sequences: {} }] })
  const before = structuredClone(hero)
  const copy = effectCopy(hero)
  expect(copy).toMatchObject({ name: `${'H'.repeat(113)} effect`, imageUrl: hero.imageUrl, assetType: 'character', columns: 4, rows: 2 })
  expect(copy.metadata).toEqual({ kind: 'sprite', category: 'effect', states, blockedColors: ['#ff00ff'], baseFrameWidth: 16, baseFrameHeight: 16 })
  expect(hero).toEqual(before)
})
