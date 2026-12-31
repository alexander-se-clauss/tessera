// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import { makeFrame, makeState } from '../../../__tests__/harness/spriteDialog'
import type { Equipment, Loadout } from '../../../model/equipment'
import type { SpriteAction, SpriteActionStep } from '../../../model/spriteActions'
import type { ObjectType } from '../../../model/types'
import { createEngine } from './harness/createEngine'

const SWORD_SHEET = 7
const step = (id: string, changes: Partial<SpriteActionStep> = {}): SpriteActionStep => ({
  id, duration: 100, body: null, parts: [{ spriteId: SWORD_SHEET, frame: makeFrame(0, 0), offsetX: 12, offsetY: 3, order: 'front' }], ...changes,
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
  return { ...game, running: () => engine['actions'].step?.id ?? null, item: () => engine['actions'].action?.itemId ?? null, at: () => [player.pixelX, player.pixelY] }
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
  expect(step.parts[0]).toMatchObject({ x: 16 - 12 - 16, y: 3, mirrorX: true })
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
    sequences: { down: { steps: [step('d1'), step('d2', { parts: [{ ...step('x').parts[0], frame: makeFrame(64, 0) }] })] } },
  })],
])('does nothing without %s', (_case, options) => {
  const { engine, tap, advance, running, player } = setup(options)
  player['sprite'].states.push({ id: 'attack', name: 'attack_down', tag: 'attack', frames: [makeFrame(0, 0)] })
  tap('j')
  advance(0.02)
  expect([running(), player.actionStep, engine['actions'].isRunning]).toEqual([null, null, false])
})

it('works without held art, if none was chosen', () => {
  const { tap, advance, running } = setup(withSwing({ sequences: { down: { steps: [step('d1', { parts: [] })] } } }))
  tap('j')
  advance(0.02)
  expect(running()).toBe('d1')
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

it('TESS-401: keeps looking in the direction in steps without a pose', () => {
  const states = ['idle', 'walk_up', 'walk_down', 'walk_left', 'walk_right'].map((name, row) => makeState(name, [makeFrame(0, row * 16), makeFrame(16, row * 16)]))
  const { engine, press, release, tap, advance, running, player } = setup({ states })
  const drawImage = vi.spyOn(engine['ctx'], 'drawImage')
  /** Row of the player frame on the sheet. */
  const row = () => {
    drawImage.mockClear()
    engine['render']()
    const [, , y] = drawImage.mock.calls.find(([image]) => (image as unknown as { name: string }).name === 'player') as unknown as number[]
    return y / 16
  }
  press('a')
  advance(0.1)
  release('a')
  advance(0.1)
  tap('j')
  advance(0.02)
  const shown = [[running(), row()]]
  advance(0.1)
  shown.push([running(), row()])
  expect(shown).toEqual([['r1', 3], ['r2', 3]])
  expect(player.direction).toBe('left')
})

describe('an action that is interrupted (TESS-379)', () => {
  const spikes = (): ObjectType => ({ ...makeObjectType('spikes', 'Spikes', 0), category: 'hazard' })
  /** The player is hurt as soon as the invincibility is over. */
  const onSpikes = () => setup({
    map: makeMap(1, 'Test', { width: 10, height: 8, objects: [makeObject('s', 'spikes', 4, 3)] }), objectTypes: [spikes()],
  })

  it.each([['in the first step', 0.06], ['in the last step', 0.16]])('ends with damage %s and can start again', (_case, delay) => {
    const { tap, press, advance, running, player, state } = onSpikes()
    player.invincibleTimer = delay
    const health = state.health.currentHalfHearts
    tap('j')
    advance(0.02)
    expect(running()).toBe('d1')
    advance(delay)
    expect([running(), player.actionStep, state.health.currentHalfHearts]).toEqual([null, null, health - 1])
    tap('j')
    advance(0.02)
    expect(running()).toBe('d1')
    advance(0.2)
    press('d')
    advance(0.04)
    expect(player.direction).toBe('right')
  })

  it('goes on while the player is invincible', () => {
    const { tap, advance, running, player } = onSpikes()
    player.invincibleTimer = 0.8
    tap('j')
    advance(0.12)
    expect(running()).toBe('d2')
  })

  it('does not start when the player is hurt in the same tick', () => {
    const { tap, advance, running } = onSpikes()
    tap('j')
    advance(0.02)
    expect(running()).toBeNull()
  })

  it('ends when the item is lost, but not when it only leaves the slot', () => {
    const { tap, advance, running, state } = setup()
    tap('j')
    advance(0.02)
    state.inventory.equipment[0] = null
    advance(0.02)
    expect(running()).toBe('d1')
    state.inventory.ownedItems.delete('sword')
    advance(0.02)
    expect(running()).toBeNull()
  })

  it('freezes in a dialogue, and the press that closes it starts nothing', () => {
    const { engine, tap, advance, running } = setup()
    tap('j')
    advance(0.06)
    engine['dialogue'].open('Hello')
    tap('l')
    advance(1)
    expect(running()).toBe('d1')
    tap('l')
    tap('k')
    advance(0.02)
    expect(engine['dialogue'].isOpen).toBe(false)
    advance(0.3)
    expect(running()).toBeNull()
  })

  it.each<[string, (engine: ReturnType<typeof setup>['engine']) => void]>([
    ['a respawn', (engine) => engine['handleGameOver']()],
    ['the end of the preview', (engine) => engine.stop()],
  ])('ends with %s', (_case, interrupt) => {
    const { engine, tap, advance, running, player } = setup()
    tap('j')
    advance(0.02)
    interrupt(engine)
    expect([running(), player.actionStep]).toEqual([null, null])
  })
})

it('reaches the object in front in the step with the active area, without touching or using it', () => {
  const contactAreas = { d2: { x: 6, y: 16, width: 4, height: 8 } }
  const equipment: Equipment = { ...EQUIPMENT, actionSets: EQUIPMENT.actionSets.map((set) => ({ ...set, behavior: { ...set.behavior, contactAreas } })) }
  const map = makeMap(1, 'Test', { width: 10, height: 8, objects: [makeObject('bush', 'bush', 4, 4)] })
  const { engine, tap, advance } = setup({ equipment, map, objectTypes: [makeObjectType('bush', 'Bush', 0)] })
  const interact = vi.spyOn(engine as unknown as { handleInteraction: () => void }, 'handleInteraction')
  const reached = () => engine['strike'].contacts.map(({ target, contactTag }) => [target.id, contactTag])
  tap('j')
  advance(0.1)
  expect(reached()).toEqual([])
  advance(0.06)
  expect(reached()).toEqual([['bush', 'slash']])
  advance(0.1)
  expect([reached().length, interact.mock.calls.length, engine['contacts'].has('bush')]).toEqual([1, 0, false])
})
