// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeFrame, makeState } from '../../__tests__/harness/spriteDialog'
import { type ActorImages, drawActionStep, drawFrame, frameBounds, type SpriteImage } from '../actionDrawing'
import type { SpriteFrame } from '../sprite'
import { resolveSpriteAction, type SpriteAction } from '../spriteActions'
import type { PlacedFrame, SpritePart } from '../spritePlacement'
import { frameAt, placeFrame } from '../spriteAnimation'
import { actionSpriteIds, movePart, stateSpriteIds } from '../spriteParts'
import { shownFrames } from '../stateMirror'

const BASE = { width: 16, height: 16 }
const cut = (x: number, y: number, width: number, height: number) => makeFrame(x, y, { pixelW: width, pixelH: height })
const sheet = (name: string) => ({ name, width: 64, height: 64 }) as unknown as SpriteImage
const images: ActorImages = { sprite: sheet('hero'), held: new Map([[7, sheet('weapons')], [8, sheet('effects')]]) }

/** Overlapping parts of three sheets with different sizes, some outside of the base frame. */
const CAPE: SpritePart = { spriteId: null, frame: cut(0, 16, 20, 18), offsetX: -3, offsetY: -1, order: 'back' }
const SWORD: SpritePart = { spriteId: 7, frame: cut(4, 8, 6, 11), offsetX: 13, offsetY: -2, order: 'front', flip: true }
const GLOW: SpritePart = { spriteId: 8, frame: cut(32, 0, 24, 5), offsetX: -9, offsetY: 7, order: 'front', flipY: true }
const PARTS = [SWORD, CAPE, GLOW]
const COMPOSED: SpriteFrame = { ...cut(16, 0, 12, 16), flipX: true, placeX: 2, placeY: -4, parts: PARTS }

type Shown = { name: string; at: number[]; mirrored: boolean; upsideDown: boolean }

/** Where each picture appears, from back to front. */
function record(draw: (ctx: CanvasRenderingContext2D) => void): Shown[] {
  const shown: Shown[] = []
  let at = { x: 0, y: 0, mirrored: false, upsideDown: false }
  const ctx = {
    save: () => {},
    restore: () => { at = { x: 0, y: 0, mirrored: false, upsideDown: false } },
    translate: (x: number, y: number) => { at = { ...at, x, y } },
    scale: (x: number, y: number) => { at = { ...at, mirrored: x < 0, upsideDown: y < 0 } },
    drawImage: (image: { name: string }, _x: number, _y: number, _w: number, _h: number, x: number, y: number, width: number, height: number) => {
      const { mirrored, upsideDown } = at
      shown.push({ name: image.name, at: [mirrored ? at.x - width : at.x + x, upsideDown ? at.y - height : at.y + y, width, height], mirrored, upsideDown })
    },
  }
  draw(ctx as unknown as CanvasRenderingContext2D)
  return shown
}
const drawn = (placed: PlacedFrame) => record((ctx) => drawFrame(ctx, placed, { images, baseFrame: BASE, origin: { x: 0, y: 0 } }))

describe('TESS-525: a frame with parts', () => {
  it('shows its pictures at their places, from back to front', () => {
    expect(drawn(placeFrame(COMPOSED, { mirrorX: false }, BASE))).toEqual([
      { name: 'hero', at: [-3, -1, 20, 18], mirrored: false, upsideDown: false },
      { name: 'hero', at: [2, -4, 12, 16], mirrored: true, upsideDown: false },
      { name: 'weapons', at: [13, -2, 6, 11], mirrored: true, upsideDown: false },
      { name: 'effects', at: [-9, 7, 24, 5], mirrored: false, upsideDown: true },
    ])
  })

  it.each([
    ['left', { mirrorX: true }, ([x, y, width, height]: number[]) => [16 - x - width, y, width, height]],
    ['up', { mirrorX: false, mirrorY: true }, ([x, y, width, height]: number[]) => [x, 16 - y - height, width, height]],
  ] as const)('is reflected as a whole about the base frame, in the game and after unlinking: %s', (side, reflection, reflect) => {
    const mirrored = drawn(placeFrame(COMPOSED, reflection, BASE))
    expect(mirrored).toEqual(drawn(placeFrame(COMPOSED, { mirrorX: false }, BASE)).map(({ name, at, mirrored: x, upsideDown: y }) => (
      { name, at: reflect(at), mirrored: x !== reflection.mirrorX, upsideDown: y !== 'mirrorY' in reflection }
    )))

    const source = makeState(side === 'left' ? 'walk_right' : 'walk_down', [COMPOSED])
    const states = [source, { ...makeState(`walk_${side}`, []), mirrorOf: source.id }]
    const [copy] = shownFrames(states, states[1], BASE)
    expect(drawn(placeFrame(copy, { mirrorX: false }, BASE))).toEqual(mirrored)
  })

  it('keeps a simple frame in the upper left corner, also if it is larger than the base frame', () => {
    const wide = cut(0, 0, 24, 20)
    expect(placeFrame(wide, { mirrorX: true }, BASE)).toEqual({ frame: wide, x: 0, y: 0, mirrorX: true })
  })

  it('TESS-548: flips a part only by its own setting, not by the one of the frame inside', () => {
    const parts = [{ ...SWORD, frame: { ...SWORD.frame, flipX: true } }, { ...GLOW, frame: { ...GLOW.frame, flipX: true } }]
    expect(drawn(placeFrame({ ...COMPOSED, parts }, { mirrorX: false }, BASE)).map(({ mirrored }) => mirrored)).toEqual([true, true, false])
  })

  it('leaves out only the parts that cannot be shown', () => {
    const parts = [{ ...SWORD, spriteId: 9 }, { ...GLOW, frame: cut(64, 0, 8, 8) }, CAPE]
    expect(drawn(placeFrame({ ...COMPOSED, parts }, { mirrorX: false }, BASE)).map(({ at }) => at)).toEqual([[-3, -1, 20, 18], [2, -4, 12, 16]])
  })

  it('has bounds around all pictures', () => {
    expect(frameBounds(placeFrame(COMPOSED, { mirrorX: false }, BASE), BASE)).toEqual({ x: -9, y: -4, width: 28, height: 21 })
  })

  it('changes all pictures at the same time', () => {
    const frames = [{ ...COMPOSED, duration: 80 }, { ...COMPOSED, duration: 40, parts: [GLOW] }].map((frame) => placeFrame(frame, { mirrorX: false }, BASE))
    expect([0, 79, 80, 119, 120].map((time) => frameAt(frames, time)?.parts?.length ?? null)).toEqual([3, 3, 1, 1, null])
  })
})

describe('TESS-525: a step with several parts', () => {
  const step = (art: SpritePart[]) => ({ id: 'r', duration: 80, body: cut(16, 0, 12, 16), parts: art })
  const action = (art: SpritePart[]): SpriteAction => ({ id: 'swing', name: 'Swing', sequences: { right: { steps: [step(art)] }, left: { mirrorOf: 'right' } } })
  const shown = (facing: 'left' | 'right', idle: PlacedFrame | null = null, body = true) => {
    const resolved = resolveSpriteAction(action(PARTS), facing, BASE)
    if (!resolved.ok) throw new Error(resolved.problem)
    const [first] = resolved.steps
    return record((ctx) => drawActionStep(ctx, body ? first : { ...first, body: null }, { images, idle, baseFrame: BASE, origin: { x: 0, y: 0 } }))
  }

  it('shows them in order and mirrors all of them', () => {
    expect(shown('right').map(({ name, at }) => [name, ...at])).toEqual([
      ['hero', -3, -1, 20, 18], ['hero', 0, 0, 12, 16], ['weapons', 13, -2, 6, 11], ['effects', -9, 7, 24, 5],
    ])
    expect(shown('left').map(({ name, at }) => [name, ...at])).toEqual([
      ['hero', -1, -1, 20, 18], ['hero', 4, 0, 12, 16], ['weapons', -3, -2, 6, 11], ['effects', 1, 7, 24, 5],
    ])
  })

  it('shows an idle pose with its own parts between them', () => {
    const idle = placeFrame({ ...cut(0, 0, 16, 16), parts: [GLOW] }, { mirrorX: false }, BASE)
    expect(shown('right', idle, false).map(({ name }) => name)).toEqual(['hero', 'hero', 'effects', 'weapons', 'effects'])
  })
})

it('TESS-525: a part moves one place at a time, also past the main picture', () => {
  const names = ({ parts, index }: ReturnType<typeof movePart>) => [parts.map(({ spriteId, order }) => `${spriteId} ${order}`), index]
  const inFront = movePart(PARTS, 1, 'front')
  expect(names(inFront)).toEqual([['null front', '7 front', '8 front'], 0])
  expect(names(movePart(inFront.parts, 0, 'front'))).toEqual([['7 front', 'null front', '8 front'], 1])
  expect(names(movePart(inFront.parts, 0, 'back'))).toEqual([['null back', '7 front', '8 front'], 0])
  expect(movePart(PARTS, 2, 'front')).toEqual({ parts: PARTS, index: 2 })
  expect(movePart(PARTS, 1, 'back')).toEqual({ parts: PARTS, index: 1 })
})

it('TESS-525: finds the other sprites that parts are cut from', () => {
  expect(stateSpriteIds([makeState('idle', [COMPOSED, cut(0, 0, 16, 16)])])).toEqual([7, 8])
  expect(actionSpriteIds([{ id: 'a', name: 'A', sequences: { right: { steps: [{ id: 'r', duration: 80, body: null, parts: PARTS }] }, left: { mirrorOf: 'right' } } }])).toEqual([7, 8])
})
