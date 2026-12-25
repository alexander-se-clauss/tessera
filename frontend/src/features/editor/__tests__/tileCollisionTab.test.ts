// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { openTile, PUT_GROUPS } from './harness/tilesetDialog'

const NO_HITBOX = { offsetX: 0, offsetY: 0, width: 0, height: 0 }
const FULL_HITBOX = { offsetX: 0, offsetY: 0, width: 16, height: 16 }
const maskWith = (isSolid: (x: number, y: number) => boolean) => (
  Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => isSolid(x, y)))
)
const openCollision = (options: Parameters<typeof openTile>[0] = {}) => openTile({ tab: 'Collision', hasImage: false, ...options })

describe('collision', () => {
  it('starts with the collision of the group', async () => {
    const { dialog } = await openCollision()
    expect(dialog.value('Collision')).toBe('Non-solid')
    expect(dialog.isMarked([0, 0])).toBe(false)
    await dialog.selectGroup('Walls')
    await dialog.selectTile([0, 0])
    expect(dialog.value('Collision')).toBe('Solid')
    expect(dialog.isMarked([0, 0])).toBe(true)
  })

  it('changes a tile to solid and back, without uploading pixels', async () => {
    const { changes, dialog, savedSettings } = await openCollision()
    await dialog.choose('Collision', 'Solid')
    expect(savedSettings('ground', 1)).toEqual({ solid: true, hitbox: FULL_HITBOX })
    expect(dialog.isMarked([0, 0])).toBe(true)
    expect(dialog.hasSettings([0, 0])).toBe(true)
    await dialog.choose('Collision', 'Non-solid')
    expect(savedSettings('ground', 1)).toEqual({ solid: false, hitbox: NO_HITBOX })
    expect(changes()).toEqual([PUT_GROUPS, PUT_GROUPS])
  })

  it('changes the type, which decides the hitbox of a solid tile', async () => {
    const { dialog, savedGroup, savedSettings } = await openCollision()
    await dialog.choose('Type', 'Water')
    expect(savedSettings('ground', 1)).toEqual({ tileType: 'water' })
    expect(savedGroup('ground').type).toBe('floor')
    await dialog.choose('Collision', 'Solid')
    expect(savedSettings('ground', 1)).toEqual({ tileType: 'water', solid: true, hitbox: { offsetX: 0, offsetY: 12, width: 16, height: 4 } })
  })

  it('paints a rectangle on an empty mask, and erases starting from a solid pixel', async () => {
    const { dialog, savedSettings } = await openCollision()
    await dialog.choose('Collision', 'Custom')
    expect(savedSettings('ground', 1)).toEqual({ solid: false, collisionMask: maskWith(() => false), hitbox: NO_HITBOX })
    expect(dialog.value('Preset')).toBe('Custom')

    await dialog.paintMask([4, 5], [6, 5], [6, 8])
    expect(savedSettings('ground', 1)).toEqual({
      solid: true,
      collisionMask: maskWith((x, y) => x >= 4 && x <= 6 && y >= 5 && y <= 8),
      hitbox: { offsetX: 4, offsetY: 5, width: 3, height: 4 },
    })
    expect([dialog.isMarked([5, 7]), dialog.isMarked([7, 7])]).toEqual([true, false])

    await dialog.paintMask([6, 8], [4, 8])
    expect(savedSettings('ground', 1)).toMatchObject({ hitbox: { offsetX: 4, offsetY: 5, width: 3, height: 3 } })
  })

  it('keeps pixels painted on the way when the pointer moves back', async () => {
    const { dialog, savedSettings } = await openCollision()
    await dialog.choose('Collision', 'Custom')
    await dialog.paintMask([0, 0], [3, 0], [1, 0])
    expect(savedSettings('ground', 1)).toMatchObject({ hitbox: { offsetX: 0, offsetY: 0, width: 4, height: 1 } })
  })

  it('does not paint unless the collision is custom', async () => {
    const { changes, dialog } = await openCollision()
    await dialog.paintMask([4, 5], [6, 5])
    expect(changes()).toEqual([])
  })

  // The masks are tested in `collisionMask.test.ts`, and each preset in `useCollisionMask.test.ts`.
  it('applies a preset of the menu and recognizes it later', async () => {
    const { dialog, savedSettings } = await openCollision()
    await dialog.choose('Collision', 'Custom')
    expect(await dialog.options('Preset')).toEqual([
      'Full', 'Top half', 'Bottom half', 'Left half', 'Right half', 'Center block',
      'Corner top left', 'Corner top right', 'Corner bottom left', 'Corner bottom right',
      'Without top left corner', 'Without top right corner', 'Without bottom left corner', 'Without bottom right corner', 'Custom',
    ])
    await dialog.choose('Preset', 'Corner top right')
    expect(savedSettings('ground', 1)).toEqual({ solid: true, collisionMask: maskWith((x, y) => x >= 8 && y < 8), hitbox: { offsetX: 8, offsetY: 0, width: 8, height: 8 } })

    await dialog.selectTile([1, 0])
    await dialog.selectTile([0, 0])
    expect(dialog.value('Collision')).toBe('Custom')
    expect(dialog.value('Preset')).toBe('Corner top right')
  })

  it('reads a saved mask that is larger than 16x16, and spans the hitbox over separate parts', async () => {
    const collisionMask = Array.from({ length: 20 }, (_, y) => Array.from({ length: 20 }, (_, x) => x === y && (x === 0 || x === 18)))
    const { dialog, savedSettings } = await openCollision({ settings: { 1: { solid: true, collisionMask } } })
    expect(dialog.value('Collision')).toBe('Custom')
    expect([dialog.isMarked([0, 0]), dialog.isMarked([15, 15])]).toEqual([true, false])
    await dialog.paintMask([14, 12])
    expect(savedSettings('ground', 1)).toEqual({
      solid: true,
      collisionMask: maskWith((x, y) => (x === 0 && y === 0) || (x === 14 && y === 12)),
      hitbox: { offsetX: 0, offsetY: 0, width: 15, height: 13 },
    })
  })

  it('clears the mask with the preset "Custom"', async () => {
    const { dialog, savedSettings } = await openCollision()
    await dialog.choose('Collision', 'Custom')
    await dialog.choose('Preset', 'Full')
    await dialog.choose('Preset', 'Custom')
    expect(savedSettings('ground', 1)).toEqual({ solid: false, collisionMask: maskWith(() => false), hitbox: NO_HITBOX })
  })

  it('turns an object into a door, which is always solid', async () => {
    const { dialog, savedSettings } = await openCollision({ group: 'Objects' })
    expect(dialog.value('Kind')).toBe('Object')
    await dialog.choose('Collision', 'Non-solid')
    await dialog.choose('Kind', 'Door')
    expect(savedSettings('objects', 4)).toEqual({ objectKind: 'door', objectCategory: 'interactive', solid: true, hitbox: NO_HITBOX })
    expect(dialog.hasText('Define the states of the door, such as "Closed" and "Open", in the States tab.')).toBe(true)
    await dialog.choose('Kind', 'Object')
    expect(savedSettings('objects', 4)).toEqual({ objectKind: 'object', objectCategory: 'interactive', solid: true, hitbox: NO_HITBOX })
  })

  it('has a smaller hitbox for solid objects', async () => {
    const { dialog, savedSettings } = await openCollision({ group: 'Objects' })
    await dialog.choose('Collision', 'Non-solid')
    await dialog.choose('Collision', 'Solid')
    expect(savedSettings('objects', 4)).toMatchObject({ hitbox: { offsetX: 2, offsetY: 6, width: 12, height: 10 } })
  })
})
