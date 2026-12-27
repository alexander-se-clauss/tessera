import { describe, expect, it, vi } from 'vitest'
import { makeEvent, makeMap, makeObject, makeObjectType } from '../../../__tests__/harness/fixtures'
import { makeFrame, makeState } from '../../../__tests__/harness/spriteDialog'
import type { MapEvent, MapObject, PlacedEnemy } from '../../../model/types'
import type { SpriteState } from '../../../sprites/types/sprite'
import { createEngine, TILE } from './harness/createEngine'
import { enemy, kind } from './harness/enemies'

/** The position in the sprite image shows which frame is drawn: 0 is the normal animation. */
const frame = (column: number, duration = 100) => makeFrame(column * TILE, 0, { duration })
const IDLE = makeState('idle', [frame(0)])
const DIE = makeState('die', [frame(1, 100), frame(2, 200)])
const SPIKES = { ...makeObjectType('spikes', 'spikes', 0), category: 'hazard' as const }
const START = { x: 3, y: 3 }
const DEATH = [[{ kind: 'death' }]]

type Setup = { states?: SpriteState[]; objects?: MapObject[]; enemies?: PlacedEnemy[]; events?: MapEvent[] }

function setup({ states = [IDLE, DIE], objects = [], enemies = [], events = [] }: Setup = {}) {
  const onOutcome = vi.fn()
  const game = createEngine({
    map: makeMap(1, 'Test', { width: 10, height: 8, objects, enemies }), spawn: START, states, events, objectTypes: [SPIKES],
    enemyKinds: new Map([['slime', kind({ type: 'patrol', axis: 'vertical', distance: 3 }, { touchDamage: 1 })]]), api: { onOutcome },
  })
  return {
    ...game,
    outcomes: () => onOutcome.mock.calls,
    kill: () => { game.engine['hurt'](6) },
    /** The column of the frame in the sprite image. */
    shown: () => {
      const draw = vi.spyOn(game.engine['ctx'], 'drawImage')
      const inverted = !!game.drawn().find(({ name }) => name === 'player')!.inverted
      const [, sourceX] = draw.mock.calls.find(([image]) => (image as unknown as { name: string }).name === 'player')!
      draw.mockRestore()
      return { frame: sourceX / TILE, inverted }
    },
  }
}

describe('TESS-440: death of the player', () => {
  it('shows every frame of "die" for its duration, then reports the death once and keeps the last frame', () => {
    const game = setup()
    game.kill()
    expect(game.shown()).toEqual({ frame: 1, inverted: false })
    game.advance(0.08)
    expect(game.shown().frame).toBe(1)
    game.advance(0.04)
    expect(game.shown().frame).toBe(2)
    game.advance(0.16)
    expect(game.outcomes()).toEqual([])
    game.advance(0.04)
    expect(game.outcomes()).toEqual(DEATH)
    game.advance(1)
    expect(game.outcomes()).toEqual(DEATH)
    expect(game.shown()).toEqual({ frame: 2, inverted: false })
  })

  it.each([
    ['no "die" state', [IDLE]],
    ['a "die" state without frames', [IDLE, makeState('die', [])]],
  ])('is reported at once with %s', (_name, states) => {
    const game = setup({ states })
    game.kill()
    expect(game.outcomes()).toEqual(DEATH)
    expect(game.shown().frame).toBe(0)
  })

  it('prefers the state of the direction that the player faces', () => {
    const states = [IDLE, DIE, makeState('die_left', [frame(5)])]
    const left = setup({ states })
    left.player.direction = 'left'
    left.kill()
    expect(left.shown().frame).toBe(5)
    const up = setup({ states })
    up.player.direction = 'up'
    up.kill()
    expect(up.shown().frame).toBe(1)
  })

  it('does not show the colors of an earlier hit', () => {
    const game = setup()
    game.engine['hurt'](1)
    expect(game.shown().inverted).toBe(true)
    game.kill()
    expect(game.shown().inverted).toBe(false)
  })

  it('freezes input, enemies, events and other outcomes meanwhile', () => {
    const game = setup({
      enemies: [enemy('slime', 6, 3)],
      events: [makeEvent(1, 4, 3, { type: 'game_end', properties: {} })],
    })
    game.kill()
    const [slime] = game.engine['enemies']
    const before = slime.pixelY
    game.press('d')
    game.engine.finishRun({ kind: 'victory', message: 'Too late' })
    game.engine.respawn()
    game.player.setCollisionPosition(4 * TILE, 3 * TILE)
    game.advance(0.2)
    expect([game.player.collisionX, slime.pixelY, game.state.health.currentHalfHearts]).toEqual([4 * TILE, before, 0])
    game.advance(0.2)
    expect(game.outcomes()).toEqual(DEATH)
  })

  it.each<[string, Setup]>([
    ['a hazard', { objects: [makeObject('s', 'spikes', START.x, START.y)] }],
    ['an enemy', { enemies: [enemy('slime', START.x + 1, START.y)] }],
  ])('plays after damage by %s', (_name, options) => {
    const game = setup(options)
    game.player.setCollisionPosition(START.x * TILE, START.y * TILE)
    game.player.invincibleTimer = 0
    game.state.takeDamage(5)
    game.advance(0.02)
    expect(game.shown().frame).toBe(1)
    expect(game.outcomes()).toEqual([])
    game.advance(0.32)
    expect(game.outcomes()).toEqual(DEATH)
  })

  it('returns to the normal animation after respawn, and plays again at the next death', () => {
    const game = setup()
    game.kill()
    game.advance(0.4)
    game.engine.respawn()
    expect(game.shown().frame).toBe(0)
    game.press('d')
    game.advance(0.1)
    game.release('d')
    expect(game.player.collisionX).toBeGreaterThan(START.x * TILE)
    game.kill()
    expect(game.shown().frame).toBe(1)
    game.advance(0.4)
    expect(game.outcomes()).toHaveLength(2)
  })

  it('stands still while the preview is paused, and ends when it is closed', () => {
    let tick: FrameRequestCallback = () => {}
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { tick = callback; return 1 })
    vi.stubGlobal('cancelAnimationFrame', () => {})
    const now = vi.spyOn(performance, 'now').mockReturnValue(0)
    const game = setup()
    game.engine.start()
    game.kill()
    game.engine.pause()
    for (let time = 100; time <= 1000; time += 100) tick(time)
    expect(game.shown().frame).toBe(1)
    now.mockReturnValue(1000)
    game.engine.resume()
    tick(1100)
    tick(1200)
    expect(game.shown().frame).toBe(2)
    expect(game.outcomes()).toEqual([])
    game.engine.stop()
    tick(1300)
    tick(1400)
    expect(game.outcomes()).toEqual([])
    now.mockRestore()
  })
})
