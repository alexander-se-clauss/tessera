import { expect, it } from 'vitest'
import { makeEvent } from '../../__tests__/harness/fixtures'
import type { MapEvent } from '../types'
import { eventsInCell, returnWarp, returnWarpsOn } from '../warp'

const destination = { mapId: 2, x: 3, y: 1 }
const warp = (id: number, properties: MapEvent['properties'] = {}) => makeEvent(id, 1, 2, { properties: { destination, bidirectional: true, ...properties } })

it('TESS-439: only a bidirectional warp with a destination has a return route', () => {
  expect(returnWarp(warp(5))).toMatchObject({ id: -5, mapId: 2, x: 3, y: 1, properties: { destination: { mapId: 1, x: 1, y: 2 } } })
  expect(returnWarp(warp(5, { bidirectional: undefined }))).toBeNull()
  expect(returnWarp(warp(5, { destination: undefined }))).toBeNull()
  expect(returnWarp({ ...warp(5), type: 'trigger' })).toBeNull()
})

it.each([
  [undefined, 'on_interact'],
  ['on_interact', 'on_interact'],
  ['on_enter', 'on_enter'],
  ['on_trigger', 'on_enter'],
])('TESS-439: a warp with the activation %s returns with %s', (activation, expected) => {
  expect(returnWarp(warp(5, { activation, oneTime: true, resetBehavior: 'on_room_exit' }))!.properties)
    .toMatchObject({ activation: expected, oneTime: true, resetBehavior: 'on_room_exit' })
})

it('TESS-439: a placed warp replaces the return route in its cell, other events do not', () => {
  const placed = (overrides: Partial<MapEvent>) => makeEvent(9, 3, 1, { mapId: 2, ...overrides })
  const inCell = (event: MapEvent) => {
    const { placed: own, back } = eventsInCell([...returnWarpsOn(2, [warp(7), warp(5)]), event], destination, 'on_interact')
    return [own?.id, back?.id]
  }
  expect(inCell(placed({ properties: { destination: { mapId: 1, x: 0, y: 0 } } }))).toEqual([9, undefined])
  expect(inCell(placed({ type: 'message' }))).toEqual([9, -5])
  expect(inCell(placed({ properties: { destination, activation: 'on_enter' } }))).toEqual([undefined, -5])
})
