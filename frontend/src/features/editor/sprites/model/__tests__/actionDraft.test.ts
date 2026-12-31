import { describe, expect, it } from 'vitest'
import { type Facing, FACINGS, resolveSpriteAction, type SpriteAction, type SpriteActionStep } from '../../../model/spriteActions'
import type { SpriteFrame } from '../../types/sprite'
import { actionContent, actionError, actionHint, addStep, changeStep, linkableSide, linkSide, makeAction, NO_POSE, ownSteps, removeStep, unlinkSide } from '../actionDraft'

const BASE = { width: 16, height: 24 }
const frame = (pixelX: number, pixelW = 16): SpriteFrame => ({
  col: 0, row: 0, spanX: 1, spanY: 1, offsetX: 0, offsetY: 0, pixelX, pixelY: 0, pixelW, pixelH: 24, duration: 150,
})
const POSE: SpriteActionStep = { id: 'pose', duration: 80, body: frame(0, 20), parts: [{ spriteId: 7, frame: frame(3, 11), offsetX: 12, offsetY: -4, order: 'back' }] }
const IDLE: SpriteActionStep = { id: 'idle', duration: 120, body: null, parts: [{ spriteId: 7, frame: frame(9, 5), offsetX: -5, offsetY: 2, order: 'front', flip: true }] }
const action = (sequences: SpriteAction['sequences']): SpriteAction => ({ id: 'swing', name: 'Swing', sequences })
const linked = () => linkSide(action({ right: { steps: [POSE, IDLE] } }), 'left', 'right')

const visuals = (value: SpriteAction, facing: Facing) => {
  const resolved = resolveSpriteAction(value, facing, BASE)
  if (!resolved.ok) throw new Error(resolved.problem)
  return resolved.steps.map(({ duration, body, parts }) => ({ duration, body, parts }))
}

describe('linking sides', () => {
  const PAIRS = [['left', 'right'], ['right', 'left'], ['up', 'down'], ['down', 'up']] as const

  it.each(PAIRS)('TESS-417: is offered for "%s" while "%s" has artwork', (facing, source) => {
    const offered = (sequences: SpriteAction['sequences']) => FACINGS.filter((side) => linkableSide(action(sequences), side))
    expect(linkableSide(action({ [source]: { steps: [POSE] } }), facing)).toBe(source)
    expect(offered({ [source]: { steps: [POSE] } })).toEqual([facing])
    expect(offered({ [source]: { steps: [IDLE] } })).toEqual([facing])
    expect(offered({ [source]: { steps: [{ id: 'empty', duration: 80, body: null, parts: [] }] } })).toEqual([])
    expect(offered({ [source]: { steps: [POSE] }, [facing]: { steps: [IDLE] } }).toSorted()).toEqual([facing, source].toSorted())
    expect(offered({ [source]: { steps: [POSE] }, [facing]: { mirrorOf: source } })).toEqual([])
  })

  it.each(PAIRS)('TESS-417: looks the same after unlinking "%s" from "%s", and like the original when mirrored back', (facing, source) => {
    const steps = [POSE, IDLE, { ...POSE, id: 'moved', flipBody: true, flipBodyY: true, bodyOffsetX: 3, bodyOffsetY: -5 }]
    const value = linkSide(action({ [source]: { steps } }), facing, source)
    const copy = unlinkSide(value, facing, BASE)
    expect(visuals(copy, facing)).toEqual(visuals(value, facing))
    const back = unlinkSide(linkSide(action({ [facing]: { steps: ownSteps(copy, facing) } }), source, facing), source, BASE)
    expect(visuals(back, source)).toEqual(visuals(value, source))
  })

  it('TESS-417: reflects a tall pose and held art about the horizontal centerline', () => {
    const tall = { ...POSE, body: { ...frame(0), pixelH: 32 }, bodyOffsetX: 3, bodyOffsetY: -5 }
    const [{ body, parts: [art] }] = visuals(linkSide(action({ down: { steps: [tall] } }), 'up', 'down'), 'up')
    expect(body).toMatchObject({ x: 3, y: -8 + 5, mirrorX: false, mirrorY: true })
    expect(art).toMatchObject({ x: 12, y: 24 + 4 - 24, mirrorX: false, mirrorY: true, order: 'back' })
  })

  it('follows later changes of the other side', () => {
    const value = changeStep(linked(), 'right', 0, { duration: 300 })
    expect(visuals(value, 'left')[0].duration).toBe(300)
  })

  it('looks the same after unlinking, with new step IDs', () => {
    const value = unlinkSide(linked(), 'left', BASE)
    expect(visuals(value, 'left')).toEqual(visuals(linked(), 'left'))
    expect(ownSteps(value, 'left').map(({ id }) => id)).not.toContain('pose')
    expect(new Set([...ownSteps(value, 'left'), ...ownSteps(value, 'right')].map(({ id }) => id)).size).toBe(4)
  })

  it('leaves the other side alone after unlinking', () => {
    const value = changeStep(unlinkSide(linked(), 'left', BASE), 'left', 0, { duration: 999 })
    expect(ownSteps(value, 'right')).toEqual([POSE, IDLE])
  })

  it('returns to the original when a flipped copy is mirrored back', () => {
    const left = ownSteps(unlinkSide(linked(), 'left', BASE), 'left')
    const back = unlinkSide(linkSide(action({ left: { steps: left } }), 'right', 'left'), 'right', BASE)
    expect(visuals(back, 'right')).toEqual(visuals(linked(), 'right'))
  })
})

describe('TESS-392: a pose with an offset', () => {
  const moved = (changes: Partial<SpriteActionStep> = {}): SpriteActionStep => ({ id: 'big', duration: 80, body: frame(0, 32), bodyOffsetX: -10, bodyOffsetY: -8, parts: [], ...changes })
  const placed = (value: SpriteAction, facing: Facing) => visuals(value, facing).map(({ body }) => [body?.x, body?.y, body?.mirrorX])

  it('moves in the direction that is shown, also if it is flipped, and is reflected on a mirrored side', () => {
    const value = linkSide(action({ right: { steps: [moved(), moved({ flipBody: true })] } }), 'left', 'right')
    // The picture is 16 px wider than the base frame.
    expect(placed(value, 'right')).toEqual([[-10, -8, false], [-26, -8, true]])
    expect(placed(value, 'left')).toEqual([[-6, -8, true], [10, -8, false]])
    const unlinked = unlinkSide(value, 'left', BASE)
    expect(placed(unlinked, 'left')).toEqual(placed(value, 'left'))
  })

  it('is a change, and is not left over for the idle pose', () => {
    const value = action({ up: { steps: [moved()] } })
    expect(actionContent(changeStep(value, 'up', 0, { bodyOffsetY: 0 }))).not.toEqual(actionContent(value))
    const without = action({ up: { steps: [{ id: 'big', duration: 80, body: null, parts: [] }] } })
    expect(actionContent(changeStep(value, 'up', 0, NO_POSE))).toEqual(actionContent(without))
  })
})

describe('steps', () => {
  it('TESS-393: keeps timing but starts each step without pose or held art', () => {
    const first = addStep(makeAction('Swing'), 'up', 0)
    expect(ownSteps(first, 'up')).toMatchObject([{ duration: 100, body: null, parts: [] }])
    const second = addStep(action({ up: { steps: [POSE, IDLE] } }), 'up', 0)
    expect(ownSteps(second, 'up').map(({ duration }) => duration)).toEqual([80, 80, 120])
    expect(ownSteps(second, 'up')[1]).toEqual({ id: expect.any(String), duration: 80, body: null, parts: [] })
    expect(ownSteps(second, 'up')[1].id).not.toBe('pose')
  })

  it('removes the direction with its last step', () => {
    expect(removeStep(action({ up: { steps: [POSE] } }), 'up', 0).sequences).toEqual({})
  })
})

it('blocks saving without a name or with a link to an empty side', () => {
  expect(actionError(linked())).toBeNull()
  expect(actionError({ ...linked(), name: ' ' })).toBe('Name is empty')
  expect(actionError({ ...linked(), name: 'a'.repeat(121) })).toBe('Name is longer than 120 characters')
  expect(actionError(removeStep(removeStep(linked(), 'right', 0), 'right', 0))).toBe('Left mirrors right, which has no steps')
})

it('only hints at missing directions and deleted sprites', () => {
  expect(actionHint(makeAction('Swing'), new Set())).toBe('No steps')
  expect(actionHint(linked(), new Set([7]))).toBe('No steps for up, down')
  expect(actionHint(linked(), new Set())).toBe('Held art of a deleted sprite')
})

it('compares the content without IDs and without the order of the directions', () => {
  const one = action({ up: { steps: [POSE] }, down: { steps: [IDLE] } })
  const same = action({ down: { steps: [{ ...IDLE, id: 'other' }] }, up: { steps: [{ ...POSE, flipBody: false }] } })
  expect(actionContent(one)).toEqual(actionContent({ ...same, id: 'x' }))
  expect(actionContent(one)).not.toEqual(actionContent(changeStep(one, 'up', 0, { flipBody: true })))
  expect(actionContent(one)).not.toEqual(actionContent(changeStep(one, 'up', 0, { flipBodyY: true })))
})
