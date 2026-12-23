import { expect, it } from 'vitest'
import { collisionErrors, configToForm, defaultPlayerForm, formToConfig } from '../playerConfigForm'

it('opens with the first sprite when available and the new player defaults', () => {
  expect(defaultPlayerForm().spriteId).toBe('')
  const form = defaultPlayerForm(8)
  expect(form.spriteId).toBe(8)
  expect(formToConfig(form, 8)).toEqual({
    spriteId: 8, moveSpeed: 3.5,
    collisionBox: { width: 12, height: 10, offsetX: 2, offsetY: 6 },
    mirrorMovements: { leftToRight: false, rightToLeft: false },
  })
})

it('loads missing mirror flags and saves the resolved sprite', () => {
  const config = { spriteId: 9, moveSpeed: 2.5, collisionBox: { width: 7, height: 8, offsetX: 4, offsetY: 3 } }
  const form = configToForm(config)
  expect(form).toMatchObject({ spriteId: 9, collisionOffsetX: '4', mirrorLeftToRight: false, mirrorRightToLeft: false })
  expect(formToConfig({ ...form, mirrorRightToLeft: true }, 2)).toEqual({
    ...config, spriteId: 2, mirrorMovements: { leftToRight: false, rightToLeft: true },
  })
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
