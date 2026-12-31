import { describe, expect, it, vi } from 'vitest'
import type { SpriteDefinition, SpriteState } from '../../../sprites/types/sprite'
import { PlayerEntity, type Direction } from '../PlayerEntity'

const DIRECTIONS: Direction[] = ['up', 'down', 'left', 'right']
const FRAME_SECONDS = 0.1

/** A state with two frames of 100 ms. */
function state(name: string, tag: SpriteState['tag'] = 'custom', frameCount = 2): SpriteState {
  const frame = { row: 0, spanX: 1, spanY: 1, offsetX: 0, offsetY: 0, duration: FRAME_SECONDS * 1000 }
  return { id: name, name, tag, frames: Array.from({ length: frameCount }, (_, col) => ({ ...frame, col })) }
}

/** A state that mirrors the state with the name `source`. */
const mirrorOf = (source: string, name: string): SpriteState => ({ ...state(name, 'custom', 0), mirrorOf: source })

/** A player that shows which state and frame it draws, e.g. "walk_left 1" or "walk_left 1 mirrored". */
function createPlayer(states: SpriteState[]) {
  // Each state has its own row on the sheet.
  const placed = states.map((item, row) => ({ ...item, frames: item.frames.map((frame) => ({ ...frame, row })) }))
  const sprite: SpriteDefinition = {
    id: '1', projectId: '1', name: 'Hero', imageUrl: '', blockedColors: [], actions: [], baseFrameWidth: 16, baseFrameHeight: 24,
    columns: 2, rows: states.length, states: placed, createdAt: '', updatedAt: '',
  }
  const player = new PlayerEntity(16, 16, {
    spriteId: 1, moveSpeed: 3, pushDuration: 0.15, invincibleDuration: 0.8, collisionBox: { width: 12, height: 10, offsetX: 2, offsetY: 6 },
  }, sprite)

  const draw = () => {
    const ctx = { save: vi.fn(), restore: vi.fn(), translate: vi.fn(), scale: vi.fn(), drawImage: vi.fn() }
    player.drawAt(ctx as unknown as CanvasRenderingContext2D, {} as HTMLImageElement, 50, 60)
    return ctx
  }

  const shown = () => {
    const ctx = draw()
    if (ctx.drawImage.mock.calls.length === 0) return null
    const [, x, y] = ctx.drawImage.mock.calls[0] as number[]
    return `${states[y / 24].name} ${x / 16 + 1}${ctx.scale.mock.calls.length > 0 ? ' mirrored' : ''}`
  }

  return {
    player,
    draw,
    shown,
    /** Shows the direction for some time and returns the drawn frame at the start and after each frame duration. */
    play(direction: Direction, moving: boolean, durations = 2) {
      player.direction = direction
      player.updateAnimation(0, moving)
      const frames = [shown()]
      for (let step = 0; step < durations; step += 1) {
        player.updateAnimation(FRAME_SECONDS, moving)
        frames.push(shown())
      }
      return frames
    },
  }
}

const WALK_STATES = DIRECTIONS.map((direction) => state(`walk_${direction}`, 'walk'))
const IDLE_STATES = DIRECTIONS.map((direction) => state(`idle_${direction}`, 'idle'))

describe('walking', () => {
  it.each(DIRECTIONS)('plays the walk animation in a loop: %s', (direction) => {
    const { play } = createPlayer([state('idle', 'idle'), ...WALK_STATES])
    expect(play(direction, true)).toEqual([`walk_${direction} 1`, `walk_${direction} 2`, `walk_${direction} 1`])
  })

  it.each(DIRECTIONS)('plays the idle animation without a walk animation: %s', (direction) => {
    const { play } = createPlayer([state('idle', 'idle')])
    expect(play(direction, true)).toEqual(['idle 1', 'idle 2', 'idle 1'])
  })

  it('starts with the first frame after a change of direction', () => {
    const { play } = createPlayer(WALK_STATES)
    expect(play('up', true, 1)).toEqual(['walk_up 1', 'walk_up 2'])
    expect(play('left', true, 0)).toEqual(['walk_left 1'])
  })

  it('keeps the frame until its duration is over', () => {
    const { player, shown } = createPlayer(WALK_STATES)
    player.updateAnimation(0.06, true)
    expect(shown()).toBe('walk_down 1')
    player.updateAnimation(0.06, true)
    expect(shown()).toBe('walk_down 2')
    // 20 ms of the second frame are over already.
    player.updateAnimation(0.085, true)
    expect(shown()).toBe('walk_down 1')
  })

  it.each(['Walk Down', 'walk-down', ' WALK_DOWN ', 'down_walk', 'hero_walk_down_2'])('accepts the state name "%s"', (name) => {
    const { play } = createPlayer([state('idle', 'idle'), state(name)])
    expect(play('down', true, 1)).toEqual([`${name} 1`, `${name} 2`])
  })

  it('accepts a state named like the direction only with the tag "walk"', () => {
    expect(createPlayer([state('idle', 'idle'), state('down', 'walk')]).play('down', true, 0)).toEqual(['down 1'])
    expect(createPlayer([state('idle', 'idle'), state('down')]).play('down', true, 0)).toEqual(['idle 1'])
  })
})

describe('standing before the first movement', () => {
  it.each(DIRECTIONS)('plays the idle animation of the direction: %s', (direction) => {
    const { play } = createPlayer([state('idle', 'idle'), ...WALK_STATES, ...IDLE_STATES])
    expect(play(direction, false)).toEqual([`idle_${direction} 1`, `idle_${direction} 2`, `idle_${direction} 1`])
  })

  it.each(DIRECTIONS)('plays the plain idle animation when there is no other: %s', (direction) => {
    const { play } = createPlayer([state('idle', 'idle')])
    expect(play(direction, false)).toEqual(['idle 1', 'idle 2', 'idle 1'])
  })

  it.each(DIRECTIONS)('plays the plain idle animation when there is a walk animation: %s', (direction) => {
    const { play } = createPlayer([...WALK_STATES, state('idle', 'idle')])
    expect(play(direction, false)).toEqual(['idle 1', 'idle 2', 'idle 1'])
  })

  it('uses the plain idle animation only for directions without their own', () => {
    const { play } = createPlayer([state('idle', 'idle'), state('idle_left', 'idle'), ...WALK_STATES])
    expect(play('left', false, 1)).toEqual(['idle_left 1', 'idle_left 2'])
    expect(play('right', false, 1)).toEqual(['idle 1', 'idle 2'])
  })

  it.each(DIRECTIONS)('shows the first walk frame without an idle animation: %s', (direction) => {
    expect(createPlayer(WALK_STATES).play(direction, false)).toEqual(Array(3).fill(`walk_${direction} 1`))
    expect(createPlayer([state('idle', 'idle', 0), ...WALK_STATES]).play(direction, false)).toEqual(Array(3).fill(`walk_${direction} 1`))
  })

  it.each(['walk_down', 'Walk Down', 'walk-down', 'down_walk'])('shows the first frame of a walk state named "%s"', (name) => {
    const { play } = createPlayer([state(name)])
    expect(play('down', false)).toEqual(Array(3).fill(`${name} 1`))
    expect(play('down', true, 1)).toEqual([`${name} 1`, `${name} 2`])
  })

  it('uses a state with the tag "idle", then the first state, when no state is named "idle"', () => {
    expect(createPlayer([state('jump', 'jump'), state('rest', 'idle')]).play('down', false, 0)).toEqual(['rest 1'])
    expect(createPlayer([state('jump', 'jump'), state('sit', 'sit')]).play('down', false, 0)).toEqual(['jump 1'])
  })

  it('draws nothing without frames', () => {
    expect(createPlayer([]).shown()).toBeNull()
    expect(createPlayer([state('idle', 'idle', 0)]).shown()).toBeNull()
  })
})

describe('TESS-345: standing after a movement', () => {
  const plainIdle = state('idle', 'idle')
  const SPRITES: Array<[string, SpriteState[]]> = [
    ['a plain idle animation', [plainIdle, ...WALK_STATES]],
    ['idle animations for each direction', [plainIdle, ...WALK_STATES, ...IDLE_STATES]],
    ['no idle animation', WALK_STATES],
  ]

  describe.each(SPRITES)('with %s', (_name, states) => {
    it.each(DIRECTIONS)('keeps the last frame: %s', (direction) => {
      const { play, player } = createPlayer(states)
      expect(play(direction, true, 1).at(-1)).toBe(`walk_${direction} 2`)
      expect(play(direction, false, 5)).toEqual(Array(6).fill(`walk_${direction} 2`))
      expect(player.direction).toBe(direction)
    })
  })

  it('continues in the same direction and starts again in a new one', () => {
    const { play } = createPlayer([plainIdle, ...WALK_STATES])
    play('left', true, 1)
    play('left', false, 3)
    expect(play('left', true)).toEqual(['walk_left 2', 'walk_left 1', 'walk_left 2'])
    play('left', false, 3)
    expect(play('right', true, 1)).toEqual(['walk_right 1', 'walk_right 2'])
    expect(play('right', false, 1)).toEqual(['walk_right 2', 'walk_right 2'])
  })

  it.each([['right', 'left'], ['left', 'right']] as const)('keeps a mirrored frame: %s', (direction, source) => {
    const { play } = createPlayer([plainIdle, state(`walk_${source}`), mirrorOf(`walk_${source}`, `walk_${direction}`), state(`idle_${source}`)])
    play(direction, true, 1)
    expect(play(direction, false)).toEqual(Array(3).fill(`walk_${source} 2 mirrored`))
  })

  it('keeps the frame of the idle animation that replaces a missing walk animation', () => {
    const { play } = createPlayer([plainIdle])
    play('up', true, 1)
    expect(play('up', false)).toEqual(Array(3).fill('idle 2'))
  })
})

describe('TESS-396: mirrored states', () => {
  it.each([['right', 'left'], ['left', 'right']] as const)('shows the other side mirrored: %s', (direction, source) => {
    const { play } = createPlayer([
      state('idle', 'idle'), state(`walk_${source}`), state(`idle_${source}`),
      mirrorOf(`walk_${source}`, `walk_${direction}`), mirrorOf(`idle_${source}`, `idle_${direction}`),
    ])
    expect(play(direction, false, 1)).toEqual([`idle_${source} 1 mirrored`, `idle_${source} 2 mirrored`])
    expect(play(direction, true)).toEqual([`walk_${source} 1 mirrored`, `walk_${source} 2 mirrored`, `walk_${source} 1 mirrored`])
    expect(play(source, true, 0)).toEqual([`walk_${source} 1`])
  })

  it.each(['walk_left', 'Walk Left', 'walk-left', 'left_walk'])('shows the first mirrored frame while standing: "%s"', (name) => {
    const { play } = createPlayer([state(name), mirrorOf(name, 'walk_right')])
    expect(play('right', false)).toEqual(Array(3).fill(`${name} 1 mirrored`))
    expect(play('right', true, 1)).toEqual([`${name} 1 mirrored`, `${name} 2 mirrored`])
  })

  it.each([['up', 'down'], ['down', 'up']] as const)('TESS-417: shows the other side upside down, within the same area: %s', (direction, source) => {
    const { play, player, draw } = createPlayer([state('idle', 'idle'), state(`walk_${source}`), mirrorOf(`walk_${source}`, `walk_${direction}`)])
    expect(play(source, true, 1)).toEqual([`walk_${source} 1`, `walk_${source} 2`])
    // Turning starts the animation again, although both sides show the same state.
    expect(play(direction, true, 1)).toEqual([`walk_${source} 1 mirrored`, `walk_${source} 2 mirrored`])
    player.updateAnimation(0, true)
    const mirrored = draw()
    expect(mirrored.translate).toHaveBeenCalledWith(50, 84)
    expect(mirrored.scale).toHaveBeenCalledWith(1, -1)
  })

  it('does not mirror a missing direction without a link', () => {
    expect(createPlayer([state('idle', 'idle'), state('walk_left')]).play('right', true, 0)).toEqual(['idle 1'])
  })

  it('mirrors the image within the same area', () => {
    const { player, draw } = createPlayer([state('walk_left'), mirrorOf('walk_left', 'walk_right')])
    player.direction = 'left'
    player.updateAnimation(0, true)
    expect(draw().drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 16, 24, 50, 60, 16, 24)

    player.direction = 'right'
    player.updateAnimation(0, true)
    const mirrored = draw()
    expect(mirrored.translate).toHaveBeenCalledWith(66, 60)
    expect(mirrored.scale).toHaveBeenCalledWith(-1, 1)
    expect(mirrored.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 16, 24, 0, 0, 16, 24)
  })
})

describe('an action step', () => {
  const pose = { frame: { row: 1, col: 1, spanX: 1, spanY: 1, offsetX: 0, offsetY: 0, duration: 100 }, x: 3, y: -2, mirrorX: false }

  it('replaces the animation until it is over', () => {
    const { player, play, draw, shown } = createPlayer([state('idle', 'idle'), ...WALK_STATES])
    play('up', true, 1)
    player.actionStep = { id: 'strike', duration: 100, body: pose, parts: [] }
    expect(draw().drawImage).toHaveBeenCalledExactlyOnceWith(expect.anything(), 16, 24, 16, 24, 53, 58, 16, 24)
    player.actionStep = null
    expect(shown()).toBe('walk_up 2')
  })

  it.each(DIRECTIONS)('without a pose shows the first idle frame of the direction: %s', (direction) => {
    const { player, play, shown } = createPlayer([state('idle', 'idle'), ...WALK_STATES, ...IDLE_STATES])
    play(direction, true, 1)
    player.actionStep = { id: 'strike', duration: 100, body: null, parts: [] }
    expect(shown()).toBe(`idle_${direction} 1`)
  })
})

it('stays visible while the player is invincible', () => {
  const { player, shown } = createPlayer([state('idle', 'idle')])
  const seen = [0.8, 0.7, 0.5, 0.3, 0.1, 0].map((left) => {
    player.invincibleTimer = left
    return shown() !== null
  })
  expect(seen).toEqual([true, true, true, true, true, true])
})
