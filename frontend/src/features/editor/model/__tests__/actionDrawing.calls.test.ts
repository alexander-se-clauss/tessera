// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { makeFrame } from '../../__tests__/harness/spriteDialog'
import { type ActorImages, canShowHeldArt, drawActionStep, type SpriteImage } from '../actionDrawing'
import { type ActionSet, resolveItemAction } from '../itemActions'
import { type Facing, resolveSpriteAction, type SpriteAction, type SpriteActionStep } from '../spriteActions'
import type { SpritePart } from '../spritePlacement'

const BASE = { width: 16, height: 16 }
const frame = (x: number, y: number, width: number, height: number) => makeFrame(x, y, { pixelW: width, pixelH: height })
const sheet = (name: string, width: number, height: number) => ({ name, width, height }) as unknown as SpriteImage
const images: ActorImages = { sprite: sheet('hero', 64, 64), held: new Map([[7, sheet('weapons', 32, 32)]]) }
const IDLE = { frame: frame(0, 0, 16, 16), x: 0, y: 0, mirrorX: true }

/** Larger than the base frame, flipped and moved. */
const POSE = { body: frame(16, 0, 24, 20), flipBody: true, flipBodyY: true, bodyOffsetX: 3, bodyOffsetY: -5 }
const HELD: SpritePart = { spriteId: 7, frame: frame(4, 8, 6, 11), offsetX: 13, offsetY: -2, order: 'front', flip: true }

const STEPS: Record<string, Partial<SpriteActionStep>> = {
  'pose': POSE,
  'pose flipped on X': { ...POSE, flipBodyY: false },
  'nothing': {},
  'held in front': { ...POSE, parts: [HELD] },
  'held behind': { ...POSE, parts: [{ ...HELD, order: 'back', flip: false, flipY: true }] },
  'held without pose': { parts: [{ ...HELD, order: 'back' }] },
  'held of the own sheet': { ...POSE, parts: [{ ...HELD, spriteId: null }] },
  'held without image': { ...POSE, parts: [{ ...HELD, spriteId: 8 }] },
  'held outside': { ...POSE, parts: [{ ...HELD, frame: frame(32, 0, 6, 11) }] },
  'held partly outside': { ...POSE, parts: [{ ...HELD, frame: frame(30, 0, 6, 11) }] },
  'pose outside': { body: frame(64, 0, 16, 16) },
}
const steps = Object.entries(STEPS).map(([id, changes], index): SpriteActionStep => ({ id, duration: 50 + index, body: null, parts: [], ...changes }))
const ACTION: SpriteAction = {
  id: 'swing', name: 'Swing', sequences: { right: { steps }, left: { mirrorOf: 'right' }, down: { steps }, up: { mirrorOf: 'down' } },
}

function resolve(facing: Facing) {
  const resolved = resolveSpriteAction(ACTION, facing, BASE)
  if (!resolved.ok) throw new Error(resolved.problem)
  return resolved.steps
}

/** Every call on the canvas in its order. */
function record(draw: (ctx: CanvasRenderingContext2D) => void) {
  const calls: string[] = []
  const log = (name: string) => (...args: unknown[]) => { calls.push(`${name} ${args.map((arg) => (typeof arg === 'number' ? arg : (arg as { name: string }).name)).join(' ')}`.trim()) }
  const ctx = Object.fromEntries(['save', 'restore', 'translate', 'scale', 'drawImage'].map((name) => [name, log(name)]))
  Object.defineProperty(ctx, 'imageSmoothingEnabled', { set: (value: boolean) => { calls.push(`smoothing ${value}`) } })
  draw(ctx as unknown as CanvasRenderingContext2D)
  return calls.join(' | ')
}

it.each<Facing>(['right', 'left', 'down', 'up'])('TESS-523: draws the same calls in the same order: %s', (facing) => {
  expect(resolve(facing).map((step) => `${step.id}: ${record((ctx) => drawActionStep(ctx, step, { images, idle: IDLE, baseFrame: BASE, origin: { x: 100.4, y: 49.6 } }))}`)).toMatchSnapshot()
})

it('TESS-523: draws nothing without a pose and an idle pose', () => {
  expect(record((ctx) => drawActionStep(ctx, { body: null, parts: [] }, { images, idle: null, baseFrame: BASE, origin: { x: 0, y: 0 } }))).toBe('')
})

it.each<Facing>(['right', 'left', 'down', 'up'])('TESS-523: resolves the same places, times and contact areas: %s', (facing) => {
  const set: ActionSet = { id: 'set', name: 'Strike', behavior: { type: 'directional_contact', contactTag: 'blade', damage: 1, contactAreas: { pose: { x: 14, y: 3, width: 11, height: 6 }, nothing: { x: -4, y: 2, width: 3, height: 5 } } } }
  const actor = { baseFrame: BASE, actions: [ACTION], bindings: [{ actionSetId: 'set', spriteActionId: 'swing' }] }
  expect(resolveItemAction(set, actor, facing)).toMatchSnapshot()
})

it('TESS-523: an action is available only if all held art can be shown', () => {
  const shown = resolve('left').filter((step) => canShowHeldArt([step], images, BASE)).map(({ id }) => id)
  expect(Object.keys(STEPS).filter((id) => !shown.includes(id))).toEqual(['held without image', 'held outside'])
  expect(canShowHeldArt(resolve('left'), images, BASE)).toBe(false)
})
