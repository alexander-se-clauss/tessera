// @vitest-environment happy-dom
import { expect, it, onTestFinished, vi } from 'vitest'
import { makeEvent } from '../../../__tests__/harness/fixtures'
import { makeFrame, makeState } from '../../../__tests__/harness/spriteDialog'
import type { MapEvent } from '../../../model/types'
import { createEngine, groupMap, TILE } from './harness/createEngine'
import { enemy, kind, sprite, SWORD } from './harness/enemies'

const PUFF = { spriteId: 7, stateId: 'state-puff', offsetX: 2, offsetY: -3 }
const effectSprites = new Map([[7, {
  sprite: { ...sprite, states: [makeState('puff', [makeFrame(0, 0, { duration: 300 }), makeFrame(16, 0, { duration: 200 })])] },
  image: { name: 'puff' } as unknown as HTMLCanvasElement,
}]])

function setup({ events = [] as MapEvent[], size = {} as { width?: number } } = {}) {
  const maps = [groupMap(1, 0, 0, size), groupMap(2, 1, 0)]
  const game = createEngine({ map: maps[0], maps, events, spawn: { x: 2, y: 2 }, effectSprites })
  return {
    ...game,
    effects: () => game.drawn().filter(({ name }) => name === 'puff').map(({ x, y }) => [x, y]),
    play: (x = 3 * TILE, y = 2 * TILE) => game.engine.playEffect(PUFF, { x, y }),
  }
}

it('TESS-522: an effect ends after its time in the game', () => {
  const game = setup()
  game.play()
  expect(game.effects()).toEqual([[50, 29]])
  game.advance(0.48)
  expect(game.effects()).toHaveLength(1)
  game.advance(0.04)
  expect(game.effects()).toEqual([])
})

it('TESS-522: the camera moves it like the map', () => {
  const game = setup({ size: { width: 30 } })
  game.player.setPosition(15 * TILE, 2 * TILE)
  game.advance(0.02)
  game.play(15 * TILE, 2 * TILE)
  const [[before]] = game.effects()
  const camera = game.engine['camera'].x
  game.player.setPosition(16 * TILE, 2 * TILE)
  game.advance(0.02)
  expect(game.engine['camera'].x).toBeGreaterThan(camera)
  expect(game.effects()[0][0]).toBe(before - (game.engine['camera'].x - camera))
})

it('TESS-522: is above the map and the player, and below the signs of a hit', () => {
  const tile = (tileIndex: number) => [{ x: 0, y: 0, tilesetId: 1, tileIndex }]
  const game = createEngine({
    map: groupMap(1, 0, 0, {}, { background: tile(0), foreground: tile(1) }),
    images: { '1:0': 'ground', '1:1': 'roof' }, effectSprites,
  })
  game.engine.playEffect(PUFF, { x: 0, y: 0 })
  game.engine['cues'].add('hit', { x: 8, y: 8 })
  const order: string[] = []
  const draw = vi.spyOn(game.engine['cues'], 'draw').mockImplementation(() => { order.push('cue') })
  const effects = game.engine['effects']
  const drawEffects = effects.draw.bind(effects)
  vi.spyOn(effects, 'draw').mockImplementation((...args) => { order.push('effect'); drawEffects(...args) })
  const names = game.drawn().map(({ name }) => name)
  expect(names.indexOf('player')).toBeGreaterThan(names.lastIndexOf('ground'))
  expect(names.indexOf('puff')).toBeGreaterThan(names.lastIndexOf('roof'))
  expect(order).toEqual(['effect', 'cue'])
  expect(draw).toHaveBeenCalled()
})

it('TESS-522: stands still in the menu, in a dialog and in a pause', () => {
  const game = setup()
  const expectStill = () => { game.advance(2); expect(game.engine['effects'].isEmpty).toBe(false) }
  game.play()
  game.tap('Backspace')
  game.advance(0.02)
  expect(game.engine['menu'].isOpen).toBe(true)
  expectStill()
  game.tap('Backspace')
  game.advance(0.02)
  game.engine['say']('Hello')
  expect(game.engine['dialogue'].isOpen).toBe(true)
  expectStill()
})

it('TESS-522: a pause of the preview stops its time', () => {
  const game = setup()
  const frames: FrameRequestCallback[] = []
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback))
  vi.stubGlobal('cancelAnimationFrame', () => {})
  let now = 0
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
  onTestFinished(() => clock.mockRestore())
  const run = (ms: number) => { for (const end = now + ms; now < end;) { now += 50; frames.pop()!(now) } }
  game.engine.start()
  game.play()
  run(200)
  game.engine.pause()
  run(5000)
  game.engine.resume()
  run(250)
  expect(game.engine['effects'].isEmpty).toBe(false)
  run(100)
  expect(game.engine['effects'].isEmpty).toBe(true)
  game.play()
  game.engine.stop()
  expect(game.engine['effects'].isEmpty).toBe(true)
})

it('TESS-522: is gone as soon as the slide to the next map starts', async () => {
  const game = setup()
  game.player.setPosition(4 * TILE, 2 * TILE)
  game.press('d')
  game.advance(0.02)
  game.play()
  await game.settle()
  expect(game.engine['activeTransition']).not.toBeNull()
  expect(game.effects()).toEqual([])
  game.advance(2)
  expect(game.mapId()).toBe(2)
  expect(game.effects()).toEqual([])
})

it.each([['another map', 2, 0], ['the same map', 1, 1]])('TESS-522: after a warp to %s', async (_name, mapId, left) => {
  const game = setup({ events: [makeEvent(1, 4, 2, { properties: { activation: 'on_enter', destination: { mapId, x: 0, y: 3 } } })] })
  game.player.setPosition(4 * TILE, 2 * TILE)
  game.advance(0.02)
  game.play()
  await game.settle()
  game.advance(0.4)
  expect(game.mapId()).toBe(mapId)
  expect(game.effects()).toHaveLength(left)
})

it('TESS-522: is gone after a respawn', () => {
  const game = setup()
  game.play()
  game.engine['handleGameOver']()
  expect(game.effects()).toEqual([])
})

it('TESS-522: art that cannot be used does not stop the game', () => {
  const game = setup()
  game.engine.playEffect({ ...PUFF, spriteId: 99 }, { x: 0, y: 0 })
  game.engine.playEffect({ ...PUFF, stateId: 'gone' }, { x: 0, y: 0 })
  game.press('d')
  game.advance(0.2)
  expect(game.player.pixelX).toBeGreaterThan(2 * TILE)
  expect(game.effects()).toEqual([])
})

it('TESS-522: changes nothing for the player, a fight and its signs', () => {
  const play = (hasEffects: boolean) => {
    const game = createEngine({ map: groupMap(1, 0, 0, { enemies: [enemy('slime', 2, 1)] }), ...SWORD, spawn: { x: 1, y: 1 }, effectSprites, enemyKinds: new Map([['slime', kind({ type: 'stand' }, { hitPoints: 3 })]]) })
    game.player.direction = 'right'
    game.tap('j')
    return Array.from({ length: 30 }, () => {
      if (hasEffects) game.engine.playEffect(PUFF, { x: 2 * TILE, y: TILE })
      game.advance(0.02)
      return game.drawn().filter(({ name }) => name !== 'puff')
    })
  }
  expect(play(true)).toEqual(play(false))
})

it('TESS-525: an effect shows all pictures of a frame for the same time', () => {
  const part = { spriteId: 8, frame: makeFrame(0, 0), offsetX: -7, offsetY: 3, order: 'back' as const }
  const composed = new Map([
    [7, { ...effectSprites.get(7)!, sprite: { ...sprite, states: [makeState('puff', [makeFrame(0, 0, { duration: 100, parts: [part] }), makeFrame(16, 0, { duration: 100 })])] } }],
    [8, { sprite, image: { name: 'smoke', width: 32, height: 32 } as unknown as HTMLCanvasElement }],
  ])
  const game = createEngine({ map: groupMap(1, 0, 0), spawn: { x: 2, y: 2 }, effectSprites: composed })
  const shown = () => game.drawn().filter(({ name }) => name === 'puff' || name === 'smoke').map(({ name, x, y }) => [name, x, y])
  game.engine.playEffect(PUFF, { x: 3 * TILE, y: 2 * TILE })
  expect(shown()).toEqual([['smoke', 43, 32], ['puff', 50, 29]])
  game.advance(0.12)
  expect(shown()).toEqual([['puff', 50, 29]])
})

it('TESS-525: the player, enemies and NPCs show the parts of their states', () => {
  const states = [makeState('idle', [makeFrame(0, 0, { parts: [{ spriteId: 8, frame: makeFrame(0, 0), offsetX: 5, offsetY: -2, order: 'front' }] })])]
  const hat = { name: 'hat', width: 32, height: 32 } as unknown as HTMLCanvasElement
  const map = { ...groupMap(1, 0, 0), enemies: [enemy('slime', 4, 3)], npcs: [{ id: 'n', spriteId: 5, x: 5, y: 5, facing: 'down' as const }] }
  const game = createEngine({
    map, spawn: { x: 1, y: 1 }, states, heldImages: new Map([[8, hat]]), enemyKinds: new Map([['slime', kind({ type: 'stand' }, { sprite: { ...sprite, states } })]]),
    npcSprites: new Map([[5, { sprite: { ...sprite, states }, image: { name: 'npc' } as unknown as HTMLCanvasElement }], [8, { sprite, image: hat }]]),
  })
  expect(game.drawn().filter(({ name }) => name === 'hat').map(({ x, y }) => [x, y]).toSorted()).toEqual([[21, 14], [69, 46], [85, 78]])
})
