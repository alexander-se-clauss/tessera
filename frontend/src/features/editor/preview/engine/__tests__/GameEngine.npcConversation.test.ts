// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { makeEvent, makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import type { Facing } from '../../../model/spriteActions'
import type { GameMap, MapEvent, PlacedNpc } from '../../../model/types'
import { createEngine, TILE } from './harness/createEngine'

const FRAME = 0.02
const npc = (x: number, y: number, messageId: number | null = null): PlacedNpc => ({ id: `npc-${x}-${y}`, spriteId: 5, x, y, facing: 'down', messageId })
const message = (id: number, x: number, y: number, text: string, properties = {}) => makeEvent(id, x, y, { type: 'message', properties: { text, ...properties } })

/** The player starts at 1,1 and looks to the right, at 2,1. */
function setup(npcs: PlacedNpc[], events: MapEvent[], map: Partial<GameMap> = {}) {
  const game = createEngine({
    map: makeMap(1, 'Test', { width: 7, height: 7, npcs, ...map }), events, spawn: { x: 1, y: 1 },
    objectTypes: [makeObjectType('sign', 'sign', 0)],
  })
  const { engine, player } = game
  player.direction = 'right'
  const page = () => {
    const { view } = engine['dialogue']
    return view && 'lines' in view ? view.lines.join(' ') : null
  }
  return {
    ...game,
    page,
    /** One press. Returns what is shown then. */
    act: () => { game.tap('k'); game.advance(FRAME); return page() },
    look: (x: number, y: number, direction: Facing) => {
      player.setPosition(x * TILE, y * TILE)
      player.direction = direction
      game.advance(FRAME)
    },
  }
}

describe('TESS-463: talking to an NPC', () => {
  it('says the message of this NPC, also if another one has the same sprite', () => {
    const { act, look } = setup([npc(2, 1, 1), npc(2, 3, 2)], [message(1, 5, 5, 'I am Ann'), message(2, 5, 6, 'I am Bob')])
    expect(act()).toBe('I am Ann')
    expect(act()).toBeNull()
    expect(act()).toBe('I am Ann')
    act()
    look(1, 3, 'right')
    expect(act()).toBe('I am Bob')
  })

  it('needs the player next to the NPC and looking at it', () => {
    const { act, look } = setup([npc(3, 1, 1)], [message(1, 3, 1, 'Hello')])
    expect(act()).toBeNull()
    look(2, 1, 'left')
    expect(act()).toBeNull()
    look(2, 1, 'right')
    expect(act()).toBe('Hello')
  })

  it('goes before a sign and an object in the cell, and nothing follows', () => {
    const sign = { ...makeObject('sign-1', 'sign', 2, 1), properties: { objectTypeId: 'sign', interaction: { type: 'talk' as const }, dialogue: 'Object' } }
    const { act } = setup([npc(2, 1, 1)], [message(1, 2, 1, 'Hello'), message(2, 2, 1, 'Sign')], { objects: [sign] })
    expect([act(), act(), act()]).toEqual(['Hello', null, 'Hello'])
  })

  it('cannot be read at the marker of the message', () => {
    const { act } = setup([npc(5, 5, 1)], [message(1, 2, 1, 'Hello')])
    expect(act()).toBeNull()
  })

  it('happens once with a one-time message, and then the sign below stays silent', () => {
    const { act } = setup([npc(2, 1, 1)], [message(1, 2, 1, 'Hello', { oneTime: true }), message(2, 2, 1, 'Sign')])
    expect([act(), act(), act()]).toEqual(['Hello', null, null])
  })

  it.each([
    ['no message', null, message(1, 5, 5, 'Other')],
    ['a deleted message', 99, message(1, 5, 5, 'Other')],
    ['a message for a trigger', 1, message(1, 5, 5, 'Other', { activation: 'on_trigger' })],
  ])('leaves the sign below usable with %s', (_name, messageId, other) => {
    const { act } = setup([npc(2, 1, messageId)], [other, message(2, 2, 1, 'Sign')])
    expect(act()).toBe('Sign')
  })

  it('does not make the cell passable', () => {
    const { player, press, advance } = setup([npc(2, 1, 1)], [message(1, 2, 1, 'Hello')])
    press('d')
    advance(1)
    expect(Math.round(player.pixelX / TILE)).toBe(1)
  })
})
