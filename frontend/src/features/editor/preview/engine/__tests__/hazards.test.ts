import { expect, it } from 'vitest'
import { makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { MapObject } from '../../../model/types'
import { hazardDamage, hurtPlayer } from '../hazards'
import { PlayerState } from '../PlayerState'

const TYPES = new Map([
  ['plant', makeObjectType('plant', 'plant', 0)],
  ['spikes', { ...makeObjectType('spikes', 'spikes', 0, 2), category: 'hazard' as const }],
])
const PLAYER = { tileX: 3, tileY: 2, invincibleTimer: 0, INVINCIBLE_DURATION: 0.8 }

function object(type: string, x: number, properties: Record<string, unknown> = {}): MapObject {
  const base = makeObject(type, type, x, 2)
  return { ...base, properties: { ...base.properties, ...properties } }
}

it.each<[string, MapObject[], number | null]>([
  ['no object', [], null],
  ['an object of another category', [object('plant', 3)], null],
  ['an object of an unknown type', [object('missing', 3)], null],
  ['a hidden hazard', [object('spikes', 3, { visible: false })], null],
  ['a hazard in the next cell', [object('spikes', 4)], null],
  ['a hazard without its own damage', [object('spikes', 3)], 1],
  ['the second cell of a hazard', [object('spikes', 2, { damageHalfHearts: 2 })], 2],
  ['a hazard without damage before another one', [object('spikes', 3, { damageHalfHearts: 0 }), object('spikes', 3)], 0],
])('damage of %s', (_name, objects, expected) => {
  expect(hazardDamage(objects, TYPES, PLAYER)).toBe(expected)
  expect(hazardDamage(objects, TYPES, { ...PLAYER, invincibleTimer: 0.01 })).toBeNull()
})

it('makes the player invincible and reports the death', () => {
  const player = { ...PLAYER }
  const state = new PlayerState()
  expect(hurtPlayer(player, state, 5)).toBe(false)
  expect([state.health.currentHalfHearts, player.invincibleTimer]).toEqual([1, 0.8])
  expect(hurtPlayer(player, state, 5)).toBe(true)
  expect(state.health.currentHalfHearts).toBe(0)
})
