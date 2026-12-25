// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeFrame, makeState } from '../../__tests__/harness/spriteDialog'
import { type ActorImages, drawActionStep, heldArtProblem } from '../actionDrawing'
import type { SpriteFrame } from '../sprite'
import { type Facing, resolveSpriteAction, type SpriteAction, type SpriteActionStep } from '../spriteActions'
import { idlePose } from '../spriteAnimation'
import type { MirrorMovements } from '../types'

type Pixels = { width: number; height: number; rows: string[] }

const image = (...rows: string[]) => ({ width: rows[0].length, height: rows.length, rows }) as Pixels & HTMLCanvasElement

/** A canvas of letters that supports what the drawing code uses. A dot is transparent. */
function createCanvas(width: number, height: number) {
  const pixels = Array.from({ length: height }, () => Array<string>(width).fill('.'))
  let transform = { x: 0, y: 0, scaleX: 1 }
  const saved: Array<typeof transform> = []
  const context = {
    imageSmoothingEnabled: true,
    save: () => { saved.push(transform) },
    restore: () => { transform = saved.pop()! },
    translate: (x: number, y: number) => { transform = { ...transform, x: transform.x + x * transform.scaleX, y: transform.y + y } },
    scale: (x: number) => { transform = { ...transform, scaleX: transform.scaleX * x } },
    drawImage: (source: Pixels, sx: number, sy: number, w: number, h: number, dx: number, dy: number) => {
      for (let row = 0; row < h; row += 1) {
        for (let col = 0; col < w; col += 1) {
          const pixel = source.rows[sy + row]?.[sx + col] ?? '.'
          const x = transform.x + (dx + col) * transform.scaleX + (transform.scaleX < 0 ? -1 : 0)
          const y = transform.y + dy + row
          if (pixel !== '.' && pixels[y]?.[x] !== undefined) pixels[y][x] = pixel
        }
      }
    },
  }
  return {
    ctx: context as unknown as CanvasRenderingContext2D,
    shown: () => pixels.map((row) => row.join('')),
    isUnchanged: () => saved.length === 0 && transform.x === 0 && transform.y === 0 && transform.scaleX === 1,
  }
}

const frame = (x: number, y: number, width: number, height: number): SpriteFrame => (
  makeFrame(x, y, { pixelW: width, pixelH: height })
)

// The body has 3×2 px. Each pose and the blade look different on both sides.
const SHEET = image('abcABC', 'def123')
const WEAPONS = image('xyz')
const BASE = { width: 3, height: 2 }
const IDLE_RIGHT = frame(0, 0, 3, 2)
const STRIKE = frame(3, 0, 3, 2)
const images: ActorImages = { sprite: SHEET, held: new Map([[7, WEAPONS]]) }

const BLADE = { spriteId: 7, frame: frame(0, 0, 3, 1), offsetX: 2, offsetY: 1, order: 'front' as const }

const step = (changes: Partial<SpriteActionStep> = {}): SpriteActionStep => ({ id: 's', duration: 100, body: STRIKE, held: BLADE, ...changes })
const action = (right: SpriteActionStep, left: SpriteAction['sequences']['left'] = { mirrorOf: 'right' }): SpriteAction => ({
  id: 'swing', name: 'Swing', sequences: { right: { steps: [right] }, left },
})

/** Draws the first step for a facing in the middle of a canvas of 9×2 px. */
function draw(spriteAction: SpriteAction, facing: Facing, { mirror, origin = { x: 3, y: 0 } }: { mirror?: MirrorMovements; origin?: { x: number; y: number } } = {}) {
  const resolved = resolveSpriteAction(spriteAction, facing, BASE)
  if (!resolved.ok) throw new Error(resolved.problem)
  const canvas = createCanvas(9, 2)
  const sprite = { states: [makeState('idle_right', [IDLE_RIGHT])] }
  drawActionStep(canvas.ctx, resolved.steps[0], { images, idle: idlePose(sprite, facing, mirror), baseFrame: BASE, origin })
  expect(canvas.isUnchanged()).toBe(true)
  return canvas.shown()
}

describe('drawActionStep', () => {
  it('draws held art in front of the body and beyond its frame', () => {
    expect(draw(action(step()), 'right')).toEqual(['...ABC...', '...12xyz.'])
  })

  it('draws held art behind the body', () => {
    expect(draw(action(step({ held: { ...BLADE, order: 'back' } })), 'right')).toEqual(['...ABC...', '...123yz.'])
  })

  it('mirrors the body, the art and its offset about the centerline', () => {
    expect(draw(action(step()), 'left')).toEqual(['...CBA...', '.zyx21...'])
    expect(draw(action(step({ held: { ...BLADE, order: 'back' } })), 'left')).toEqual(['...CBA...', '.zy321...'])
  })

  it('shows the own art of both sides without a link', () => {
    const left = { steps: [step({ held: { ...BLADE, offsetX: -2, offsetY: 0 } })] }
    expect(draw(action(step(), left), 'left')).toEqual(['.xyzBC...', '...123...'])
  })

  // The sprite has only "idle_right". The setting for walking decides about the idle pose, never about the action.
  it.each<[string, Facing, MirrorMovements | undefined, string[]]>([
    ['right', 'right', undefined, ['...abc...', '...dexyz.']],
    ['right with mirrored walking', 'right', { leftToRight: true, rightToLeft: true }, ['...abc...', '...dexyz.']],
    ['left', 'left', undefined, ['...abc...', '.zyxef...']],
    ['left with mirrored walking', 'left', { leftToRight: true, rightToLeft: true }, ['...cba...', '.zyxed...']],
  ])('uses the idle pose of the facing for a step without a pose: %s', (_case, facing, mirror, expected) => {
    expect(draw(action(step({ body: null })), facing, { mirror })).toEqual(expected)
  })

  it('does not mirror a pose of the action again when walking is mirrored', () => {
    expect(draw(action(step()), 'left', { mirror: { leftToRight: true, rightToLeft: true } })).toEqual(draw(action(step()), 'left'))
  })

  it('stays on whole pixels', () => {
    expect(draw(action(step()), 'right', { origin: { x: 2.6, y: 0.4 } })).toEqual(['...ABC...', '...12xyz.'])
  })

  it('draws what is visible of an actor at the edge', () => {
    expect(draw(action(step()), 'right', { origin: { x: -2, y: 0 } })).toEqual(['C........', 'xyz......'])
    expect(draw(action(step()), 'left', { origin: { x: -2, y: -1 } })).toEqual(['1........', '.........'])
  })

  it.each([
    ['of a deleted sprite', { ...BLADE, spriteId: 8 }, 'missing_image'],
    ['beside the image', { ...BLADE, frame: frame(3, 0, 3, 1) }, 'outside_image'],
  ])('leaves out held art %s and reports it', (_case, held, problem) => {
    const spriteAction = action(step({ held }))
    expect(draw(spriteAction, 'right')).toEqual(['...ABC...', '...123...'])
    const resolved = resolveSpriteAction(spriteAction, 'right', BASE)
    expect(resolved.ok && heldArtProblem(resolved.steps[0].held!, images, BASE)).toBe(problem)
  })

  it('can take held art from the sprite itself', () => {
    const own = { ...BLADE, spriteId: null, frame: frame(0, 0, 1, 1) }
    expect(draw(action(step({ held: own })), 'right')).toEqual(['...ABC...', '...12a...'])
  })
})
