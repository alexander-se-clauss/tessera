import { describe, expect, it } from 'vitest'
import { makeFrame } from '../../__tests__/harness/spriteDialog'
import type { SpriteFrame } from '../sprite'
import type { Facing, SpriteAction, SpriteActionStep } from '../spriteActions'
import { type ActionActor, type ActionSet, contactWorldRect, type Rect, rectsOverlap, resolveItemAction } from '../itemActions'

const BASE = { width: 16, height: 16 }

const pixels = (x: number, y: number, width: number, height: number): SpriteFrame => ({
  ...makeFrame(0, 0), pixelX: x, pixelY: y, pixelW: width, pixelH: height,
})

const step = (id: string, changes: Partial<SpriteActionStep> = {}): SpriteActionStep => ({
  id, duration: 100, body: null, parts: [], ...changes,
})

/** 6×11 px of art, held to the right of the body. */
const BLADE = pixels(40, 8, 6, 11)
const heldRight = { spriteId: 7, frame: BLADE, offsetX: 13, offsetY: -2, order: 'back' as const }

const ACTION: SpriteAction = {
  id: 'swing',
  name: 'Swing',
  sequences: {
    up: { steps: [step('up-1')] },
    down: { steps: [step('down-1'), step('down-2')] },
    right: { steps: [step('right-1', { duration: 80 }), step('right-2', { duration: 120, body: makeFrame(1, 0), parts: [heldRight] }), step('right-3')] },
    left: { mirrorOf: 'right' },
  },
}

const AREAS: Record<string, Rect> = {
  'up-1': { x: 5, y: -11, width: 6, height: 11 },
  'down-2': { x: 5, y: 16, width: 6, height: 11 },
  'right-2': { x: 14, y: 3, width: 11, height: 6 },
}

const SET: ActionSet = {
  id: 'set-1', name: 'Strike', behavior: { type: 'directional_contact', contactTag: 'sharp', damage: 2, contactAreas: AREAS },
}

const actorWith = (changes: Partial<ActionActor> = {}): ActionActor => ({
  baseFrame: BASE, actions: [ACTION], bindings: [{ actionSetId: 'set-1', spriteActionId: 'swing' }], ...changes,
})

const withSequences = (sequences: SpriteAction['sequences']) => actorWith({ actions: [{ ...ACTION, sequences: { ...ACTION.sequences, ...sequences } }] })

function resolve(facing: Facing, actor = actorWith(), actionSet = SET) {
  const result = resolveItemAction(actionSet, actor, facing)
  if (!result.ok) throw new Error(result.problem)
  return result.action
}

const areas = (facing: Facing, actor?: ActionActor, origin = { x: 0, y: 0 }) => (
  resolve(facing, actor).steps.map((resolved) => contactWorldRect(resolved, origin))
)

describe('resolveItemAction', () => {
  it.each<[Facing, (Rect | null)[]]>([
    ['up', [{ x: 105, y: 39, width: 6, height: 11 }]],
    ['down', [null, { x: 105, y: 66, width: 6, height: 11 }]],
    ['right', [null, { x: 114, y: 53, width: 11, height: 6 }, null]],
    ['left', [null, { x: 91, y: 53, width: 11, height: 6 }, null]],
  ])('gives the active areas in the world when facing %s', (facing, expected) => {
    expect(areas(facing, undefined, { x: 100, y: 50 })).toEqual(expected)
  })

  it('moves the area with the actor, also between two pixels', () => {
    expect(areas('up', undefined, { x: -3.5, y: 0.25 })).toEqual([{ x: 1.5, y: -10.75, width: 6, height: 11 }])
  })

  it.each([
    [{ width: 16, height: 16 }, -9, -3],
    [{ width: 24, height: 32 }, -1, 5],
    [{ width: 15, height: 20 }, -10, -4],
  ])('mirrors about the centerline of a body of %o', (baseFrame, areaX, heldX) => {
    const mirrored = resolve('left', actorWith({ baseFrame })).steps[1]
    expect(mirrored.contactArea).toEqual({ x: areaX, y: 3, width: 11, height: 6 })
    expect(mirrored.parts[0]).toMatchObject({ x: heldX, y: -2, mirrorX: true })
  })

  it.each([['up', 'down'], ['down', 'up']] as const)('TESS-417: mirrors an area beside the center, art and pose from top to bottom: %s', (facing, source) => {
    const own = step('right-2', { duration: 120, body: pixels(0, 0, 16, 20), parts: [heldRight] })
    const actor = withSequences({ [source]: { steps: [own] }, [facing]: { mirrorOf: source } })
    const [mirrored] = resolve(facing, actor).steps
    expect(mirrored).toMatchObject({ id: 'right-2', duration: 120, contactArea: { x: 14, y: 16 - 3 - 6, width: 11, height: 6 } })
    expect(mirrored.parts[0]).toMatchObject({ x: 13, y: 16 + 2 - 11, mirrorX: false, mirrorY: true, order: 'back' })
    expect(mirrored.body).toMatchObject({ x: 0, y: -4, mirrorX: false, mirrorY: true })
    expect(resolve(source, actor).steps[0].contactArea).toEqual(AREAS['right-2'])
  })

  it('keeps timing, step IDs, art and draw order of a mirrored sequence', () => {
    const left = resolve('left').steps
    const right = resolve('right').steps
    expect(left.map(({ id, duration }) => [id, duration])).toEqual(right.map(({ id, duration }) => [id, duration]))
    expect(left[1].parts[0]).toMatchObject({ spriteId: 7, frame: BLADE, order: 'back' })
    expect(right[1].parts[0]).toMatchObject({ x: 13, y: -2, mirrorX: false })
    expect(left[1].body).toMatchObject({ frame: makeFrame(1, 0), x: 0, mirrorX: true })
  })

  it('reflects a body pose that is wider than the base frame', () => {
    const wide = pixels(0, 0, 20, 16)
    const actor = withSequences({ right: { steps: [step('right-1', { body: wide })] } })
    expect(resolve('right', actor).steps[0].body).toMatchObject({ x: 0, mirrorX: false })
    expect(resolve('left', actor).steps[0].body).toMatchObject({ x: -4, mirrorX: true })
  })

  it('can mirror from left to right', () => {
    const actor = withSequences({ left: { steps: [step('right-2', { parts: [{ ...heldRight, offsetX: -5 }] })] }, right: { mirrorOf: 'left' } })
    expect(resolve('right', actor).steps[0]).toMatchObject({ parts: [{ x: 15 }], contactArea: { x: -9 } })
  })

  it('follows changes of the source, but not when the side has its own steps', () => {
    const changed = { steps: [step('right-2', { duration: 40 })] }
    const linked = withSequences({ right: changed })
    expect(resolve('left', linked).steps.map(({ duration }) => duration)).toEqual([40])

    const own = withSequences({ right: changed, left: { steps: [step('left-1', { duration: 300, body: makeFrame(3, 0) })] } })
    expect(resolve('left', own).steps).toEqual([
      { id: 'left-1', duration: 300, body: { frame: makeFrame(3, 0), x: 0, y: 0, mirrorX: false }, parts: [], contactArea: null },
    ])
  })

  it('keeps the reach when only the art moves', () => {
    const moved = withSequences({ right: { steps: [step('right-2', { parts: [{ ...heldRight, offsetX: 40, offsetY: 9 }] })] } })
    expect(areas('right', moved)).toEqual([AREAS['right-2']])
    expect(areas('left', moved)).toEqual([{ ...AREAS['right-2'], x: -9 }])
  })

  it('ignores areas of steps that do not exist', () => {
    const actor = withSequences({ up: { steps: [step('new'), step('toString')] } })
    expect(areas('up', actor)).toEqual([null, null])
  })

  it.each<[string, ActionActor, Facing, string]>([
    ['no binding, although an animation has the name of the set', actorWith({ bindings: [], actions: [{ ...ACTION, name: 'Strike' }] }), 'up', 'missing_binding'],
    ['a binding to a deleted animation', actorWith({ actions: [{ ...ACTION, id: 'other' }] }), 'up', 'missing_sprite_action'],
    ['no sequence for the facing', withSequences({ up: undefined }), 'up', 'missing_sequence'],
    ['a sequence without steps', withSequences({ up: { steps: [] } }), 'up', 'missing_sequence'],
    ['a deleted mirror source', withSequences({ right: undefined }), 'left', 'broken_mirror'],
    ['an empty mirror source', withSequences({ right: { steps: [] } }), 'left', 'broken_mirror'],
    ['sides that mirror each other', withSequences({ right: { mirrorOf: 'left' } }), 'left', 'broken_mirror'],
    ['a side that mirrors itself', withSequences({ left: { mirrorOf: 'left' } }), 'left', 'broken_mirror'],
    ['a vertical facing that mirrors', withSequences({ up: { mirrorOf: 'right' } }), 'up', 'broken_mirror'],
  ])('reports %s', (_case, actor, facing, problem) => {
    expect(resolveItemAction(SET, actor, facing)).toEqual({ ok: false, problem })
  })
})

describe('rectsOverlap', () => {
  const area = { x: 10, y: 10, width: 6, height: 11 }

  it.each<[string, Rect, boolean]>([
    ['touches the right edge', { x: 16, y: 10, width: 16, height: 16 }, false],
    ['covers the last column', { x: 15, y: 10, width: 16, height: 16 }, true],
    ['touches the left edge', { x: -6, y: 10, width: 16, height: 16 }, false],
    ['covers the first column', { x: -5, y: 10, width: 16, height: 16 }, true],
    ['touches the lower edge', { x: 10, y: 21, width: 16, height: 16 }, false],
    ['covers the last row', { x: 10, y: 20, width: 16, height: 16 }, true],
    ['touches the upper edge', { x: 10, y: -6, width: 16, height: 16 }, false],
    ['covers the first row', { x: 10, y: -5, width: 16, height: 16 }, true],
  ])('%s: %o is %s', (_case, target, expected) => {
    expect(rectsOverlap(area, target)).toBe(expected)
    expect(rectsOverlap(target, area)).toBe(expected)
  })
})
