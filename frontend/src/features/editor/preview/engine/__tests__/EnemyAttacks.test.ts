import { expect, it } from 'vitest'
import type { Facing, SpriteAction } from '../../../model/spriteActions'
import type { AttackAction, EnemyAttack } from '../../../model/types'
import { type Attacker, EnemyAttacks } from '../EnemyAttacks'
import { sprite } from './harness/enemies'

const step = (id: string, duration = 100) => ({ id, duration, body: null, parts: [] })
const action = (id: string, sequences: SpriteAction['sequences']): SpriteAction => ({ id, name: id, sequences })
const ACTIONS = [
  action('windup', { right: { steps: [step('w1'), step('w2')] }, up: { steps: [step('wu')] } }),
  action('bite', { right: { steps: [step('b1')] } }),
]
const show = (spriteActionId: string, changes: Partial<AttackAction> = {}): AttackAction => ({ type: 'action', spriteActionId, damage: 1, contactAreas: {}, ...changes })
const pause = (duration: number) => ({ type: 'pause' as const, duration })
const attack = (id: string, changes: Partial<EnemyAttack> = {}): EnemyAttack => ({ id, name: id, range: 1, cooldown: 0, sequence: [show('bite')], ...changes })
const COMBO = attack('combo', { cooldown: 500, sequence: [show('windup'), pause(150), show('bite')] })

/** The player is half a tile to the right. `log` has every reported step, and the turns of the enemy. */
function setup(attacks: EnemyAttack[], actions = ACTIONS) {
  const log: string[] = []
  const place: { side: Facing; gap: number | null } = { side: 'right', gap: 0.5 }
  const attacker: Attacker = { side: () => place.side, gap: () => place.gap, face: (direction) => { log.push(`face ${direction}`) } }
  const all = new EnemyAttacks(attacks, { ...sprite, actions }, { sprite: {} as HTMLCanvasElement, held: new Map() })
  return {
    all, log, place,
    start: () => all.start(attacker),
    running: () => all['run']?.attack.id ?? null,
    advance: (ms: number) => all.update(ms / 1000, attacker, ({ id }) => { log.push(id) }),
  }
}

it('runs action, pause and action in order, each for its time', () => {
  const { all, start, advance } = setup([COMBO])
  const shown: Array<string | null> = []
  expect(start()).toBe(true)
  for (let time = 0; all.isRunning; time += 50) {
    shown.push(all.step?.id ?? null)
    advance(50)
  }
  expect(shown).toEqual(['w1', 'w1', 'w2', 'w2', null, null, null, 'b1', 'b1'])
})

it('reports every step of a long frame once, and returns the time that is left', () => {
  const { all, log, start, advance } = setup([COMBO])
  start()
  expect(advance(500)).toBeCloseTo(0.05)
  expect(log).toEqual(['face right', 'w1', 'w2', 'face right', 'b1'])
  expect(all.isRunning).toBe(false)
  // The time that is left already counts for the cooldown.
  advance(440)
  expect(start()).toBe(false)
  advance(20)
  expect(start()).toBe(true)
})

it('turns only before an action', () => {
  const { log, place, start, advance } = setup([attack('a', { sequence: [show('windup'), pause(100), show('windup')] })])
  start()
  place.side = 'up'
  advance(250)
  expect(log).toEqual(['face right', 'w1', 'w2'])
  advance(60)
  expect(log).toEqual(['face right', 'w1', 'w2', 'face up', 'wu'])
})

it('ends when the next action has no steps for the new side, and cools down', () => {
  const { all, place, start, advance } = setup([COMBO])
  start()
  place.side = 'up'
  advance(350)
  expect(all.isRunning).toBe(false)
  place.side = 'right'
  expect(start()).toBe(false)
  advance(500)
  expect(start()).toBe(true)
})

it('uses the first attack that is in range and has cooled down', () => {
  const { place, start, running, advance } = setup([attack('near', { cooldown: 300 }), attack('far', { range: 3, cooldown: 100 })])
  const next = () => { start(); const id = running(); advance(100); return id }
  // Both cool down during the third one. "far" is ready again after 100 ms, "near" after 300 ms.
  expect([next(), next(), next(), next(), next()]).toEqual(['near', 'far', null, 'far', 'near'])
  place.gap = 1
  advance(300)
  expect(next()).toBe('near')
  place.gap = 1.01
  expect(next()).toBe('far')
  advance(100)
  place.gap = 3.01
  expect(next()).toBeNull()
  place.gap = null
  expect(next()).toBeNull()
})

it.each<[string, EnemyAttack]>([
  ['a missing action, also later in the sequence', attack('a', { sequence: [show('bite'), show('gone')] })],
  ['the area of a deleted step', attack('a', { sequence: [show('bite', { contactAreas: { gone: { x: 0, y: 0, width: 1, height: 1 } } })] })],
  ['held art that cannot be shown', attack('a', { sequence: [show('armed')] })],
])('does not start with %s, but uses the next attack', (_name, broken) => {
  const frame = sprite.states[0].frames[0]
  const armed = action('armed', { right: { steps: [{ ...step('x'), parts: [{ spriteId: 99, frame, offsetX: 0, offsetY: 0, order: 'front' as const }] }] } })
  const { start, running } = setup([broken, attack('b')], [...ACTIONS, armed])
  start()
  expect(running()).toBe('b')
})

it('reports nothing more after it was cancelled in a step', () => {
  const { all, start } = setup([COMBO])
  start()
  const seen: string[] = []
  const rest = all.update(1, { side: () => 'right', gap: () => 0, face: () => {} }, ({ id }) => { seen.push(id); all.cancel() })
  expect([seen, rest, all.isRunning, all.step]).toEqual([['w1'], 0, false, null])
})
