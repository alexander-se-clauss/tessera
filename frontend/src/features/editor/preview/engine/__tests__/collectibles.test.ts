import { describe, expect, it } from 'vitest'
import { makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { MapObject } from '../../../model/types'
import { collectReward, findCollectible } from '../collectibles'
import { PlayerState } from '../PlayerState'

const TYPES = new Map([['item', makeObjectType('item', 'item', 0)]])
const TILE_SIZE = { tileWidth: 16, tileHeight: 32 }

function item(id: string, properties: Record<string, unknown> = {}, interaction: Record<string, unknown> = {}): MapObject {
  const base = makeObject(id, 'item', 1, 1)
  return { ...base, properties: { ...base.properties, interaction: { type: 'collect', ...interaction } as never, ...properties } }
}

describe('findCollectible', () => {
  const find = (objects: MapObject[], x: number, y: number) => findCollectible(objects, TYPES, { x, y, width: 2, height: 2 }, TILE_SIZE)?.id

  // The hitbox is in the middle of the cell: x from 20 to 28, y from 44 to 52.
  it.each([
    [18, 48, undefined], [18.5, 48, 'a'], [27.5, 48, 'a'], [28, 48, undefined],
    [24, 42, undefined], [24, 42.5, 'a'], [24, 51.5, 'a'], [24, 52, undefined],
  ])('a box at %s,%s finds %s', (x, y, expected) => {
    expect(find([item('a')], x, y)).toBe(expected)
  })

  it('finds the topmost visible object that can be collected', () => {
    const objects = [item('low'), item('high'), item('hidden', { visible: false }), item('sign', { interaction: { type: 'talk' } }), item('plain', { interaction: null })]
    expect(find(objects, 24, 48)).toBe('high')
  })
})

describe('collectReward', () => {
  it('gives the item in the scope of the inventory and returns the trigger', () => {
    const state = new PlayerState()
    expect(collectReward(item('a', {}, { lootType: 'small_key', lootAmount: 2, triggerId: 'go' }), state, 7)).toMatchObject({ triggerId: 'go' })
    expect(state.inventory.smallKeys).toEqual({ 7: 2 })
  })

  it('supports the older properties', () => {
    const state = new PlayerState()
    const old = item('a', { firesTriggerId: 'old' }, { itemType: 'equipment', itemId: 'sword', triggerId: 'go' })
    expect(collectReward(old, state, 7)).toMatchObject({ triggerId: 'old' })
    expect(state.inventory.equipment).toEqual(['sword', null])
  })

  it('returns an empty reward without a trigger, and null for other objects', () => {
    const state = new PlayerState()
    expect(collectReward(item('a'), state, 7)).toMatchObject({ triggerId: undefined })
    expect(collectReward(item('a', { interaction: null }), state, 7)).toBeNull()
    expect(collectReward(item('a', { interaction: { type: 'talk' } }), state, 7)).toBeNull()
    expect(state).toEqual(new PlayerState())
  })
})
