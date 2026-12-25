import { describe, expect, it } from 'vitest'
import {
  buildEffectiveMask,
  cloneMask,
  customPreviewMask,
  defaultHitboxForType,
  deriveHitboxFromMask,
  emptyMask,
  hasAnyCollision,
  MASK_PRESETS,
  presetCollisionMask,
  type MaskPreset,
} from '../collisionMask'

const NO_HITBOX = { offsetX: 0, offsetY: 0, width: 0, height: 0 }

/** The mask in quarters of 4x4 cells: "#" is full, "." is empty, "?" is partly filled. */
const draw = (mask: boolean[][]) => Array.from({ length: 4 }, (_, row) => Array.from({ length: 4 }, (_, column) => {
  const cells = mask.slice(row * 4, row * 4 + 4).flatMap((line) => line.slice(column * 4, column * 4 + 4))
  return cells.every(Boolean) ? '#' : cells.some(Boolean) ? '?' : '.'
}).join(''))

const sizeOf = (mask: boolean[][]) => [mask.length, ...new Set(mask.map((row) => row.length))]
const countOf = (mask: boolean[][]) => mask.flat().filter(Boolean).length

const PRESETS: Record<Exclude<MaskPreset, 'custom'>, string[]> = {
  full: ['####', '####', '####', '####'],
  top: ['####', '####', '....', '....'],
  bottom: ['....', '....', '####', '####'],
  left: ['##..', '##..', '##..', '##..'],
  right: ['..##', '..##', '..##', '..##'],
  center: ['????', '?##?', '?##?', '????'],
  cornerTl: ['##..', '##..', '....', '....'],
  cornerTr: ['..##', '..##', '....', '....'],
  cornerBl: ['....', '....', '##..', '##..'],
  cornerBr: ['....', '....', '..##', '..##'],
  notCornerTl: ['..##', '..##', '####', '####'],
  notCornerTr: ['##..', '##..', '####', '####'],
  notCornerBl: ['####', '####', '..##', '..##'],
  notCornerBr: ['####', '####', '##..', '##..'],
}

describe('presets', () => {
  it('are listed in the order of the menu', () => {
    expect(MASK_PRESETS).toEqual([...Object.keys(PRESETS), 'custom'])
  })

  it.each(Object.entries(PRESETS))('%s', (preset, expected) => {
    const mask = presetCollisionMask(preset as keyof typeof PRESETS)
    expect(sizeOf(mask)).toEqual([16, 16])
    expect(draw(mask)).toEqual(expected)
  })

  it('has a border of two cells around the center', () => {
    const mask = presetCollisionMask('center')
    expect(countOf(mask)).toBe(144)
    expect(deriveHitboxFromMask(mask, 16, 16)).toEqual({ offsetX: 2, offsetY: 2, width: 12, height: 12 })
  })

  it('shows 16 scattered cells for "custom"', () => {
    expect(countOf(customPreviewMask())).toBe(16)
  })

  it('returns a new mask every time', () => {
    presetCollisionMask('full')[0][0] = false
    expect(presetCollisionMask('full')[0][0]).toBe(true)
  })
})

describe('buildEffectiveMask', () => {
  it('fills the tile or leaves it empty without a saved mask', () => {
    expect(draw(buildEffectiveMask(null, true))).toEqual(PRESETS.full)
    expect(hasAnyCollision(buildEffectiveMask(null, false))).toBe(false)
  })

  it('prefers a saved mask, also an empty one', () => {
    expect(hasAnyCollision(buildEffectiveMask(emptyMask(), true))).toBe(false)
  })

  it.each([['empty', []], ['not square', [true, false, true]]])('ignores a mask that is %s, like the map and the preview', (_name, mask) => {
    expect(draw(buildEffectiveMask(mask, true))).toEqual(PRESETS.full)
  })

  it('scales a flat list to 16x16', () => {
    expect(draw(buildEffectiveMask([true, false, false, true], false))).toEqual(['##..', '##..', '..##', '..##'])
  })

  it('fills up a mask that is too small or has rows of different lengths', () => {
    const mask = buildEffectiveMask([[true], [], [false, true]], true)
    expect(sizeOf(mask)).toEqual([16, 16])
    expect(countOf(mask)).toBe(2)
    expect([mask[0][0], mask[2][1]]).toEqual([true, true])
  })

  it('cuts off what lies outside of 16x16', () => {
    const mask = buildEffectiveMask(Array.from({ length: 32 }, () => Array.from({ length: 32 }, () => true)), false)
    expect(sizeOf(mask)).toEqual([16, 16])
    expect(countOf(mask)).toBe(256)
  })
})

describe('deriveHitboxFromMask', () => {
  it('is empty for an empty mask', () => {
    expect(deriveHitboxFromMask(emptyMask(), 32, 32)).toEqual(NO_HITBOX)
  })

  it.each([
    ['one cell', [[15, 15]], { offsetX: 15, offsetY: 15, width: 1, height: 1 }],
    ['separate parts', [[3, 12], [10, 4]], { offsetX: 3, offsetY: 4, width: 8, height: 9 }],
  ])('spans %s', (_name, cells, hitbox) => {
    const mask = emptyMask()
    for (const [x, y] of cells) mask[y][x] = true
    expect(deriveHitboxFromMask(mask, 16, 16)).toEqual(hitbox)
    const { offsetX, offsetY, width, height } = hitbox
    expect(deriveHitboxFromMask(mask, 32, 64)).toEqual({ offsetX: offsetX * 2, offsetY: offsetY * 4, width: width * 2, height: height * 4 })
    expect(hasAnyCollision(mask)).toBe(true)
  })
})

describe('defaultHitboxForType', () => {
  it.each([
    ['floor', { offsetX: 0, offsetY: 0, width: 16, height: 16 }],
    ['wall', { offsetX: 0, offsetY: 0, width: 16, height: 16 }],
    ['water', { offsetX: 0, offsetY: 12, width: 16, height: 4 }],
    ['object', { offsetX: 2, offsetY: 6, width: 12, height: 10 }],
  ] as const)('%s', (type, hitbox) => {
    expect(defaultHitboxForType(type, true, 16, 16)).toEqual(hitbox)
    const { offsetX, offsetY, width, height } = hitbox
    expect(defaultHitboxForType(type, true, 32, 32)).toEqual({ offsetX: offsetX * 2, offsetY: offsetY * 2, width: width * 2, height: height * 2 })
    expect(defaultHitboxForType(type, false, 32, 32)).toEqual(NO_HITBOX)
  })
})

it('cloneMask copies the rows', () => {
  const mask = emptyMask()
  cloneMask(mask)[0][0] = true
  expect(mask[0][0]).toBe(false)
})
