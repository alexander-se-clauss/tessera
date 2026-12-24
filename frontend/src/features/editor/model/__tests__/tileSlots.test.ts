import { describe, expect, it } from 'vitest'
import { compareSlots, positionOfTile, refByRefSlots, refByTilePosition, savedTileSettings, slotOfTile, slotPosition, tileOfSlot } from '../tileSlots'
import type { TileGroup } from '../types'

describe('slots and tile indexes', () => {
  it('convert into each other row by row', () => {
    expect(positionOfTile(9, 4)).toEqual({ col: 1, row: 2 })
    expect(slotOfTile(9, 4)).toBe('1,2')
    expect(tileOfSlot('1,2', 4)).toBe(9)
  })

  it('treat a sheet without columns as one column', () => {
    expect(slotOfTile(3, 0)).toBe('0,3')
    expect(tileOfSlot('0,3', 0)).toBe(3)
  })

  it('read missing parts of a slot as 0', () => {
    expect(slotPosition('')).toEqual({ col: 0, row: 0 })
    expect(slotPosition('2')).toEqual({ col: 2, row: 0 })
  })

  it('sort by number, not by text', () => {
    expect(['0,10', '10,2', '9,2'].sort(compareSlots)).toEqual(['9,2', '10,2', '0,10'])
  })
})

describe('references of a group', () => {
  const [first, second] = [{ tileId: 7, x: 0, y: 0 }, { tileId: 8, x: 1, y: 0 }]
  const group: TileGroup = {
    id: 'a', name: 'A', type: 'floor', tiles: ['2,0', '1,0', '0,0'], tileRefSlots: ['0,0', '1,0'], tileRefs: [first, second],
    metadata: { tileOverrides: { 7: { solid: true } } },
  }

  it('depend on the policy', () => {
    expect(['0,0', '1,0', '2,0'].map((slot) => refByRefSlots(group, slot))).toEqual([first, second, undefined])
    expect(['0,0', '1,0', '2,0'].map((slot) => refByTilePosition(group, slot))).toEqual([undefined, second, first])
  })

  it('are the same with both policies without tileRefSlots', () => {
    const plain = { ...group, tileRefSlots: undefined }
    for (const slot of ['0,0', '1,0', '2,0', '5,5']) expect(refByRefSlots(plain, slot)).toBe(refByTilePosition(plain, slot))
  })

  it('lead to the settings of a tile', () => {
    expect(savedTileSettings(group, 7)).toEqual({ solid: true })
    expect(savedTileSettings(group, 8)).toBeUndefined()
    expect(savedTileSettings(group, undefined)).toBeUndefined()
    expect(savedTileSettings({ ...group, metadata: undefined }, 7)).toBeUndefined()
  })
})
