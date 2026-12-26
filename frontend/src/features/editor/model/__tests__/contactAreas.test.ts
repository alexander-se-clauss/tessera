import { describe, expect, it } from 'vitest'
import { defaultContactArea, mirroredContactAreas, moveContactArea, setContactArea } from '../contactAreas'
import type { SpriteAction, SpriteActionStep } from '../spriteActions'

const area = { x: 16, y: 2, width: 10, height: 12 }

describe('changes', () => {
  it.each([['up', 0, -24], ['down', 0, 24], ['left', -16, 0], ['right', 16, 0]] as const)('start in front of the actor for "%s"', (facing, x, y) => {
    expect(defaultContactArea(facing, { width: 16, height: 24 })).toEqual({ x, y, width: 16, height: 24 })
  })

  it('stay within the limits of the server', () => {
    expect(setContactArea({}, 'a', { x: -600, y: 600.4, width: 0, height: 900 })).toEqual({ a: { x: -512, y: 512, width: 1, height: 512 } })
  })

  it('belong to one step', () => {
    const both = setContactArea(setContactArea({}, 'a', area), 'b', area)
    expect(setContactArea(both, 'a', null)).toEqual({ b: area })
  })
})

describe('repair', () => {
  const step = (id: string): SpriteActionStep => ({ id, duration: 100, body: null, held: null })
  const right = { steps: [step('r1'), step('r2')] }
  const swing = (left: SpriteAction['sequences']['left']): SpriteAction => ({ id: 'swing', name: 'Swing', sequences: { down: { steps: [step('d1'), step('d2')] }, right, left } })

  it('moves an area to another step', () => {
    expect(moveContactArea({ gone: area, d1: area }, 'gone', 'd2')).toEqual({ d1: area, d2: area })
  })

  it('TESS-417: mirrors the areas of up and down from top to bottom', () => {
    const unlinked: SpriteAction = { id: 'swing', name: 'Swing', sequences: { down: { steps: [step('d1')] }, up: { steps: [step('u1')] } } }
    expect(mirroredContactAreas({ d1: area }, unlinked, 'up', { width: 16, height: 24 })).toEqual({ u1: { ...area, y: 10 } })
    expect(mirroredContactAreas({ u1: area }, unlinked, 'down', { width: 16, height: 24 })).toEqual({ d1: { ...area, y: 10 } })
  })

  it('mirrors the areas of the opposite side for own steps without areas', () => {
    const unlinked = swing({ steps: [step('l1'), step('l2')] })
    const size = { width: 16, height: 16 }
    expect(mirroredContactAreas({ r1: area }, unlinked, 'left', size)).toEqual({ l1: { ...area, x: -10 } })
    expect(mirroredContactAreas({ r1: area, l2: area }, unlinked, 'left', size)).toBeNull()
    expect(mirroredContactAreas({ d1: area }, unlinked, 'left', size)).toBeNull()
    expect(mirroredContactAreas({ r1: area }, unlinked, 'down', size)).toBeNull()
    expect(mirroredContactAreas({ r1: area }, swing({ steps: [step('l1')] }), 'left', size)).toBeNull()
  })
})
