import { expect, it } from 'vitest'
import { makeFrame, makeState } from '../../../__tests__/harness/spriteDialog'
import type { SpriteDefinition, SpriteState } from '../../../model/sprite'
import type { VisualEffect } from '../../../model/visualEffects'
import { VisualEffects } from '../VisualEffects'
import { sprite } from './harness/enemies'

const timed = (x: number, duration: number) => makeFrame(x, 0, { duration })
const source = (name: string, states: SpriteState[], changes: Partial<SpriteDefinition> = {}) => ({ sprite: { ...sprite, ...changes, states }, image: { name } as unknown as HTMLCanvasElement })
const effect = (spriteId: number, state: string, offsetX = 0, offsetY = 0): VisualEffect => ({ spriteId, stateId: `state-${state}`, offsetX, offsetY })

const sprites = new Map([
  [1, source('puff', [makeState('puff', [timed(0, 100), timed(16, 50), timed(32, 200)]), makeState('spark', [timed(48, 100)])])],
  [2, source('leaves', [
    makeState('fall_right', [makeFrame(0, 0, { pixelW: 40, pixelH: 24 })]),
    { ...makeState('fall_left', []), mirrorOf: 'state-fall_right' },
    makeState('fall_down', [makeFrame(0, 0, { pixelW: 40, pixelH: 24, flipY: true }), makeFrame(0, 0, { pixelW: 8, pixelH: 12 })]),
    { ...makeState('fall_up', []), mirrorOf: 'state-fall_down' },
    // Without pixels, the size comes from the grid.
    makeState('grid', [{ col: 1, row: 2, spanX: 2, spanY: 1, offsetX: 3, offsetY: 0, duration: 100 }]),
  ], { baseFrameWidth: 20, baseFrameHeight: 10 })],
])

/** Image, source rectangle and place of everything that is drawn. A reflection is a transform before. */
function draw(effects: VisualEffects, camera = { x: 0, y: 0 }) {
  const calls: unknown[][] = []
  const ctx = {
    save: () => {}, restore: () => {},
    translate: (x: number, y: number) => calls.push(['translate', x, y]),
    scale: (x: number, y: number) => calls.push(['scale', x, y]),
    drawImage: (image: { name: string }, ...numbers: number[]) => calls.push([image.name, ...numbers]),
  }
  effects.draw(ctx as unknown as CanvasRenderingContext2D, camera)
  return calls
}
/** The column of the sheet of each drawn frame. */
const columns = (effects: VisualEffects) => draw(effects).map(([, x]) => Number(x) / 16)

it('TESS-522: shows every frame for its own duration, once', () => {
  const effects = new VisualEffects(sprites)
  effects.play(effect(1, 'puff'), { x: 0, y: 0 })
  const seen = Array.from({ length: 15 }, () => {
    const [column = null] = columns(effects)
    effects.update(0.025)
    return column
  })
  expect(seen).toEqual([0, 0, 0, 0, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, null])
  expect(effects.isEmpty).toBe(true)
})

it('TESS-522: a long step skips frames or ends the effect', () => {
  const effects = new VisualEffects(sprites)
  effects.play(effect(1, 'puff'), { x: 0, y: 0 })
  effects.update(0.25)
  expect(columns(effects)).toEqual([2])
  effects.update(5)
  expect(effects.isEmpty).toBe(true)
})

it('TESS-522: the same and other effects run on their own, and the latest one is in front', () => {
  const effects = new VisualEffects(sprites)
  effects.play(effect(1, 'puff'), { x: 0, y: 0 })
  effects.update(0.1)
  effects.play(effect(1, 'puff'), { x: 0, y: 0 })
  effects.play(effect(1, 'spark'), { x: 0, y: 0 })
  expect(columns(effects)).toEqual([1, 0, 3])
  effects.update(0.1)
  expect(columns(effects)).toEqual([2, 1])
  effects.update(0.15)
  expect(columns(effects)).toEqual([2])
})

it('TESS-522: keeps its place in the world while the camera moves', () => {
  const effects = new VisualEffects(sprites)
  const origin = { x: 100, y: 50 }
  const reference = effect(1, 'puff', -5, 7)
  effects.play(reference, origin)
  origin.x = 0
  reference.offsetX = 0
  expect(draw(effects)).toEqual([['puff', 0, 0, 16, 16, 95, 57, 16, 16]])
  expect(draw(effects, { x: 30.4, y: 10 })).toEqual([['puff', 0, 0, 16, 16, 65, 47, 16, 16]])
})

it('TESS-522: draws frames of any size, mirrored on both axes within their own area', () => {
  const drawn = (state: string, seconds = 0) => {
    const effects = new VisualEffects(sprites)
    effects.play(effect(2, state, 1, 2), { x: 10, y: 20 })
    effects.update(seconds)
    return draw(effects)
  }
  expect(drawn('fall_right')).toEqual([['leaves', 0, 0, 40, 24, 11, 22, 40, 24]])
  expect(drawn('fall_left')).toEqual([['translate', 51, 22], ['scale', -1, 1], ['leaves', 0, 0, 40, 24, 0, 0, 40, 24]])
  expect(drawn('fall_down')).toEqual([['translate', 11, 46], ['scale', 1, -1], ['leaves', 0, 0, 40, 24, 0, 0, 40, 24]])
  // The flip of the frame and the one of the link cancel each other.
  expect(drawn('fall_up')).toEqual([['leaves', 0, 0, 40, 24, 11, 22, 40, 24]])
  expect(drawn('fall_up', 0.15)).toEqual([['translate', 11, 34], ['scale', 1, -1], ['leaves', 0, 0, 8, 12, 0, 0, 8, 12]])
  expect(drawn('grid')).toEqual([['leaves', 23, 20, 40, 10, 11, 22, 40, 10]])
})

it('TESS-522: leaves out an effect without usable art', () => {
  const effects = new VisualEffects(sprites)
  for (const reference of [effect(9, 'puff'), effect(1, 'gone')]) effects.play(reference, { x: 0, y: 0 })
  expect(effects.isEmpty).toBe(true)
  const without = new VisualEffects()
  without.play(effect(1, 'puff'), { x: 0, y: 0 })
  expect(without.isEmpty).toBe(true)
})
