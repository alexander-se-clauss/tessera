// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeMap, makeObject } from '../../../__tests__/harness/fixtures'
import { makeFrame } from '../../../__tests__/harness/spriteDialog'
import type { Equipment, Loadout } from '../../../model/equipment'
import type { SpriteAction, SpriteActionStep } from '../../../model/spriteActions'
import { createEngine } from './harness/createEngine'

const SWORD_SHEET = 7
const step = (id: string, changes: Partial<SpriteActionStep> = {}): SpriteActionStep => ({
  id, duration: 100, body: null, held: { spriteId: SWORD_SHEET, frame: makeFrame(0, 0), offsetX: 12, offsetY: 3, order: 'front' }, ...changes,
})
const SWING: SpriteAction = {
  id: 'swing', name: 'Swing',
  sequences: { up: { steps: [step('u1')] }, down: { steps: [step('d1'), step('d2')] }, right: { steps: [step('r1'), step('r2')] }, left: { mirrorOf: 'right' } },
}
const EQUIPMENT: Equipment = {
  revision: 1,
  items: [{ id: 'sword', name: 'Sword', icon: null, actionSetId: 'slash' }, { id: 'stick', name: 'Stick', icon: null, actionSetId: 'poke' }],
  actionSets: ['slash', 'poke'].map((id) => ({ id, name: id, behavior: { type: 'directional_contact', contactTag: id, damage: 1, contactAreas: {} } })),
}
const LOADOUT: Loadout = {
  actionBindings: ['slash', 'poke'].map((actionSetId) => ({ actionSetId, spriteActionId: 'swing' })),
  ownedItemIds: ['sword', 'stick'], startingSlots: ['sword', 'stick'],
}
const swordSheet = { name: 'sword', width: 32, height: 32 } as unknown as HTMLCanvasElement

function setup(options: Parameters<typeof createEngine>[0] = {}) {
  const game = createEngine({
    map: makeMap(1, 'Test', { width: 10, height: 8 }), spawn: { x: 4, y: 3 }, equipment: EQUIPMENT, actions: [SWING], heldImages: new Map([[SWORD_SHEET, swordSheet]]),
    player: { loadout: LOADOUT }, ...options,
  })
  const { player, engine } = game
  return { ...game, running: () => engine['actions'].step?.id ?? null, item: () => engine['actions'].itemId, at: () => [player.pixelX, player.pixelY] }
}

describe.each([['j', 'sword'], ['l', 'stick']])('the button %s', (button, itemId) => {
  it('plays the action of its item once', () => {
    const { tap, advance, running, item, drawn } = setup()
    tap(button)
    advance(0.02)
    expect([running(), item()]).toEqual(['d1', itemId])
    expect(drawn().map(({ name }) => name)).toEqual(['player', 'sword'])
    advance(0.1)
    expect(running()).toBe('d2')
    advance(0.1)
    expect([running(), item()]).toEqual([null, null])
    expect(drawn().map(({ name }) => name)).toEqual(['player'])
  })
})

it('does not repeat while the key is held', () => {
  const { press, advance, running } = setup()
  press('j')
  advance(0.3)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', repeat: true }))
  advance(0.02)
  expect(running()).toBeNull()
})

it('locks movement and facing, and drops presses until the last step is over', () => {
  const { tap, press, advance, running, player, at } = setup()
  tap('j')
  advance(0.02)
  const start = at()
  press('d')
  tap('j')
  advance(0.18)
  expect([player.direction, at()]).toEqual(['down', start])
  advance(0.02)
  expect(running()).toBeNull()
  advance(0.06)
  expect(player.direction).toBe('right')
  expect(player.pixelX).toBeGreaterThan(start[0])
})

it('uses the facing of a turn in the same frame, with the mirrored art', () => {
  const { press, tap, advance, running, drawn, player } = setup()
  press('a')
  tap('j')
  advance(0.02)
  expect([player.direction, running()]).toEqual(['left', 'r1'])
  const step = player.actionStep!
  expect(step.held).toMatchObject({ x: 16 - 12 - 16, y: 3, mirrorX: true })
  expect(drawn()).toHaveLength(2)
})

it('interacts instead when K is pressed in the same frame', () => {
  const { engine, tap, advance, running } = setup()
  const interact = vi.spyOn(engine as unknown as { handleInteraction: () => void }, 'handleInteraction')
  tap('j')
  tap('k')
  advance(0.02)
  expect([interact.mock.calls.length, running()]).toEqual([1, null])
  tap('j')
  advance(0.02)
  tap('k')
  advance(0.3)
  expect(interact).toHaveBeenCalledTimes(1)
})

const withSwing = (changes: Partial<SpriteAction>) => ({ actions: [{ ...SWING, ...changes }] })
it.each<[string, Parameters<typeof createEngine>[0]]>([
  ['a binding', { player: { loadout: { ...LOADOUT, actionBindings: [] } } }],
  ['the animation, although a state has the tag "attack"', { actions: [] }],
  ['steps for the direction', withSwing({ sequences: { up: SWING.sequences.up } })],
  ['the image of the held art', { heldImages: new Map() }],
  ['held art inside the image, in a later step', withSwing({
    sequences: { down: { steps: [step('d1'), step('d2', { held: { ...step('x').held!, frame: makeFrame(64, 0) } })] } },
  })],
])('does nothing without %s', (_case, options) => {
  const { engine, tap, advance, running, player } = setup(options)
  player['sprite'].states.push({ id: 'attack', name: 'attack_down', tag: 'attack', frames: [makeFrame(0, 0)] })
  tap('j')
  advance(0.02)
  expect([running(), player.actionStep, engine['actions'].isRunning]).toEqual([null, null, false])
})

it('works without held art, if none was chosen', () => {
  const { tap, advance, running } = setup(withSwing({ sequences: { down: { steps: [step('d1', { held: null })] } } }))
  tap('j')
  advance(0.02)
  expect(running()).toBe('d1')
})

it('ends with a respawn', () => {
  const spikes = makeObject('s', 'spikes', 4, 3)
  const { engine, tap, advance, running, player } = setup({ map: makeMap(1, 'Test', { width: 10, height: 8, objects: [spikes] }) })
  tap('j')
  advance(0.02)
  engine['handleGameOver']()
  expect([running(), player.actionStep]).toEqual([null, null])
})

it('freezes with the menu, continues the captured action after a swap, and drops presses from the menu', () => {
  const { tap, advance, running, item, drawn } = setup()
  tap('j')
  advance(0.06)
  tap('Backspace')
  advance(0.02)
  // Puts the stick, the second item, into the slot of the sword.
  tap('d')
  tap('1')
  tap('j')
  advance(1)
  expect([running(), item()]).toEqual(['d1', 'sword'])
  tap('Backspace')
  advance(0.02)
  expect([running(), item()]).toEqual(['d1', 'sword'])
  advance(0.2)
  expect([running(), drawn().map(({ name }) => name)]).toEqual([null, ['player']])
  tap('j')
  advance(0.02)
  expect(item()).toBe('stick')
})
