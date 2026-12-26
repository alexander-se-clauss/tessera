import { expect, it } from 'vitest'
import { configToForm, defaultPlayerForm, formToConfig } from '../playerConfigForm'

it('opens with the first sprite when available and the new player defaults', () => {
  expect(defaultPlayerForm().spriteId).toBe('')
  const form = defaultPlayerForm(8)
  expect(form.spriteId).toBe(8)
  expect(formToConfig(form, 8)).toEqual({
    spriteId: 8, moveSpeed: 3.5, pushDuration: 0.15, invincibleDuration: 0.8,
    collisionBox: { width: 12, height: 10, offsetX: 2, offsetY: 6 },
  })
})

it('loads a configuration and saves the resolved sprite', () => {
  const config = { spriteId: 9, moveSpeed: 2.5, pushDuration: 0.4, invincibleDuration: 2, collisionBox: { width: 7, height: 8, offsetX: 4, offsetY: 3 } }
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

it.each([null, undefined])('shows the default push duration for a project without one: %s', (pushDuration) => {
  const config = { spriteId: 9, moveSpeed: 2.5, pushDuration, collisionBox: { width: 7, height: 8, offsetX: 4, offsetY: 3 } }
  expect(formToConfig(configToForm(config), 9).pushDuration).toBe(0.15)
})

it.each([['', 0.15], ['0', 0.05], ['0.05', 0.05], ['2', 2], ['2.05', 2]])('keeps the push duration "%s" within the limits', (value, expected) => {
  expect(formToConfig({ ...defaultPlayerForm(), pushDuration: value }, 1).pushDuration).toBe(expected)
})

it.each([null, undefined])('TESS-411: shows the default invincible time for a project without one: %s', (invincibleDuration) => {
  const config = { spriteId: 9, moveSpeed: 2.5, invincibleDuration, collisionBox: { width: 7, height: 8, offsetX: 4, offsetY: 3 } }
  expect(formToConfig(configToForm(config), 9).invincibleDuration).toBe(0.8)
})

it.each([['', 0.8], ['0', 0.2], ['0.2', 0.2], ['5', 5], ['5.1', 5]])('TESS-411: keeps the invincible time "%s" within the limits', (value, expected) => {
  expect(formToConfig({ ...defaultPlayerForm(), invincibleDuration: value }, 1).invincibleDuration).toBe(expected)
})
