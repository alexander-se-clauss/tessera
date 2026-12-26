import { describe, expect, it } from 'vitest'
import { collisionErrors, configToForm, defaultPlayerForm, formToConfig, resizeCollisionBox } from '../playerConfigForm'

it('opens with the first sprite when available and the new player defaults', () => {
  expect(defaultPlayerForm().spriteId).toBe('')
  const form = defaultPlayerForm(8)
  expect(form.spriteId).toBe(8)
  expect(formToConfig(form, 8)).toEqual({
    spriteId: 8, moveSpeed: 3.5, pushDuration: 0.15,
    collisionBox: { width: 12, height: 10, offsetX: 2, offsetY: 6 },
  })
})

it('loads a configuration and saves the resolved sprite', () => {
  const config = { spriteId: 9, moveSpeed: 2.5, pushDuration: 0.4, collisionBox: { width: 7, height: 8, offsetX: 4, offsetY: 3 } }
  const form = configToForm(config)
  expect(form).toMatchObject({ spriteId: 9, collisionOffsetX: '4' })
  expect(formToConfig(form, 2)).toEqual({ ...config, spriteId: 2 })
})

it.each([
  ['', 3, 12, 10, 0],
  ['-500', 0.1, 1, 1, 0],
  ['500', 20, 256, 256, 256],
  ['256', 20, 256, 256, 256],
  ['4.9', 4.9, 4, 4, 4],
] as const)('converts speed and collision fields containing "%s"', (value, speed, width, height, offset) => {
  const config = formToConfig({
    ...defaultPlayerForm(), moveSpeed: value, collisionWidth: value, collisionHeight: value,
    collisionOffsetX: value, collisionOffsetY: value,
  }, 1)
  expect(config.moveSpeed).toBe(speed)
  expect(config.collisionBox).toEqual({ width, height, offsetX: offset, offsetY: offset })
})

it.each([
  ['1', undefined, undefined],
  ['256', undefined, undefined],
  ['0', 'Whole number, 1 to 256', undefined],
  ['', 'Whole number, 1 to 256', 'Whole number, 0 to 256'],
  ['257', 'Whole number, 1 to 256', 'Whole number, 0 to 256'],
  ['-1', 'Whole number, 1 to 256', 'Whole number, 0 to 256'],
  ['5.9', 'Whole number, 1 to 256', 'Whole number, 0 to 256'],
])('checks collision fields containing "%s"', (value, size, offset) => {
  const fields = { collisionWidth: value, collisionHeight: value, collisionOffsetX: value, collisionOffsetY: value }
  expect(collisionErrors({ ...defaultPlayerForm(), ...fields })).toEqual(Object.fromEntries(
    Object.entries({ collisionWidth: size, collisionHeight: size, collisionOffsetX: offset, collisionOffsetY: offset }).filter(([, error]) => error),
  ))
})

it.each([null, undefined])('shows the default push duration for a project without one: %s', (pushDuration) => {
  const config = { spriteId: 9, moveSpeed: 2.5, pushDuration, collisionBox: { width: 7, height: 8, offsetX: 4, offsetY: 3 } }
  expect(formToConfig(configToForm(config), 9).pushDuration).toBe(0.15)
})

it.each([['', 0.15], ['0', 0.05], ['0.05', 0.05], ['2', 2], ['2.05', 2]])('keeps the push duration "%s" within the limits', (value, expected) => {
  expect(formToConfig({ ...defaultPlayerForm(), pushDuration: value }, 1).pushDuration).toBe(expected)
})

describe('TESS-251: resizing the collision box', () => {
  const box = { width: 8, height: 6, offsetX: 4, offsetY: 3 }

  it.each([
    ['top-left', { x: -1, y: -1 }, { width: 6, height: 7, offsetX: 6, offsetY: 2 }],
    ['top', { x: 0, y: -1 }, { width: 8, height: 7, offsetX: 4, offsetY: 2 }],
    ['top-right', { x: 1, y: -1 }, { width: 10, height: 7, offsetX: 4, offsetY: 2 }],
    ['left', { x: -1, y: 0 }, { width: 6, height: 6, offsetX: 6, offsetY: 3 }],
    ['right', { x: 1, y: 0 }, { width: 10, height: 6, offsetX: 4, offsetY: 3 }],
    ['bottom-left', { x: -1, y: 1 }, { width: 6, height: 5, offsetX: 6, offsetY: 3 }],
    ['bottom', { x: 0, y: 1 }, { width: 8, height: 5, offsetX: 4, offsetY: 3 }],
    ['bottom-right', { x: 1, y: 1 }, { width: 10, height: 5, offsetX: 4, offsetY: 3 }],
  ] as const)('moves only the dragged sides: %s', (_name, handle, expected) => {
    expect(resizeCollisionBox(box, handle, 2.4, -0.6)).toEqual(expected)
  })

  it.each([
    ['the origin', { x: -1, y: -1 }, -500, { width: 12, height: 9, offsetX: 0, offsetY: 0 }],
    ['the opposite side', { x: -1, y: -1 }, 500, { width: 1, height: 1, offsetX: 11, offsetY: 8 }],
    ['the smallest size', { x: 1, y: 1 }, -500, { ...box, width: 1, height: 1 }],
    ['the largest size', { x: 1, y: 1 }, 500, { ...box, width: 256, height: 256 }],
  ] as const)('stops at %s', (_name, handle, distance, expected) => {
    expect(resizeCollisionBox(box, handle, distance, distance)).toEqual(expected)
  })

  it('stays within the largest offset and size far away from the origin', () => {
    const far = { width: 256, height: 40, offsetX: 200, offsetY: 250 }
    expect(resizeCollisionBox(far, { x: -1, y: -1 }, -500, 500)).toEqual({ width: 256, height: 34, offsetX: 200, offsetY: 256 })
  })
})
