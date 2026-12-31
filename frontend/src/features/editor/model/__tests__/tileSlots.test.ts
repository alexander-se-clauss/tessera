import { describe, expect, it } from 'vitest'
import { compareSlots, positionOfTile, refOfSlot, savedTileSettings, slotOfTile, slotPosition, tileOfSlot } from '../tileSlots'
import type { TileGroup } from '../types'

describe('slots and tile indexes', () => {
  it('convert into each other row by row', () => {
    expect(positionOfTile(9, 4)).toEqual({ col: 1, row: 2 })
    expect(slotOfTile(9, 4)).toBe('1,2')
    expect(tileOfSlot('1,2', 4)).toBe(9)
  })

  it('start with the slot 0,0 and continue in the next row', () => {
    expect([0, 3, 4].map((index) => slotOfTile(index, 4))).toEqual(['0,0', '3,0', '0,1'])
    expect(['0,0', '3,0', '0,1'].map((slot) => tileOfSlot(slot, 4))).toEqual([0, 3, 4])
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

  it('are parallel to tileRefSlots, else to tiles', () => {
    const slots = ['0,0', '1,0', '2,0', '5,5']
    expect(slots.map((slot) => refOfSlot(group, slot))).toEqual([first, second, undefined, undefined])
    expect(slots.map((slot) => refOfSlot({ ...group, tileRefSlots: undefined }, slot))).toEqual([undefined, second, first, undefined])
  })

  it('lead to the settings of a tile', () => {
    expect(savedTileSettings(group, 7)).toEqual({ solid: true })
    expect(savedTileSettings(group, 8)).toBeUndefined()
    expect(savedTileSettings(group, undefined)).toBeUndefined()
    expect(savedTileSettings({ ...group, metadata: undefined }, 7)).toBeUndefined()
  })
})
