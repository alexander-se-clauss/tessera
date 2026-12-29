// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { makeEvent } from '../../../__tests__/harness/fixtures'
import { makeFrame, makeState } from '../../../__tests__/harness/spriteDialog'
import type { MapEvent } from '../../../model/types'
import { createEngine, groupMap, TILE } from './harness/createEngine'

const IDLE = makeState('idle', [makeFrame(0, 0)])
const DIE = makeState('die', [makeFrame(TILE, 0, { duration: 300 })])
const GOAL = makeEvent(1, 2, 1, { type: 'game_end', properties: { activation: 'on_enter' } })
const CHECKPOINT = makeEvent(2, 2, 1, { type: 'checkpoint', properties: { activation: 'on_enter' } })
const WARP = makeEvent(3, 3, 1, { type: 'warp', properties: { activation: 'on_enter', destination: { mapId: 2, x: 1, y: 1 } } })

/** The log has the sounds and the moment when the dialog opens. */
function setup({ canDie = true, events = [] }: { canDie?: boolean; events?: MapEvent[] } = {}) {
  const log: string[] = []
  const maps = [groupMap(1, 0, 0), groupMap(2, 3, 3, { mapGroupId: 9 })]
  const game = createEngine({
    map: maps[0], maps, spawn: { x: 1, y: 1 }, events, states: canDie ? [IDLE, DIE] : [IDLE],
    api: {
      onOutcome: ({ kind }) => { log.push(`dialog: ${kind}`) },
      onMapChange: ({ id }) => { log.push(`map ${id}`) },
      sounds: {
        play: (cue) => { if (cue !== 'footstep') log.push(cue) }, changeFights: vi.fn(), run: vi.fn(),
        finish: (...cues) => { log.push(`end: ${cues.join(' or ')}`) }, reset: () => { log.push('reset') },
      },
    },
  })
  return {
    ...game, log,
    kill: () => { game.engine['hurt'](99) },
    enter: (x: number) => { game.player.setPosition(x * TILE, TILE); game.advance(0.02) },
  }
}

it('TESS-487: the death sounds at the lethal damage, and game over with the dialog', () => {
  const { advance, engine, kill, log } = setup()
  kill()
  expect(log).toEqual(['end: playerDeath'])
  advance(1)
  expect(log).toEqual(['end: playerDeath', 'gameOver', 'dialog: death'])
  engine.respawn()
  advance(0.5)
  expect(log.slice(3)).toEqual(['reset', 'respawn'])
})

it('TESS-487: a death without an animation has one sound', () => {
  const { advance, kill, log } = setup({ canDie: false })
  kill()
  advance(1)
  expect(log).toEqual(['end: gameOver or playerDeath', 'dialog: death'])
})

it('TESS-487: the first of several endings counts', () => {
  const victory = setup({ events: [GOAL] })
  victory.enter(2)
  victory.kill()
  victory.advance(1)
  expect(victory.log).toEqual(['end: victory', 'dialog: victory'])
  victory.engine.stop()
  const death = setup({ events: [GOAL] })
  death.kill()
  death.enter(2)
  death.advance(1)
  expect(death.log).toEqual(['end: playerDeath', 'gameOver', 'dialog: death'])
})

it('TESS-487: a respawn at a checkpoint on another map ends there', async () => {
  const { advance, engine, enter, kill, log, mapId, settle } = setup({ canDie: false, events: [CHECKPOINT, WARP] })
  enter(2)
  enter(3)
  await settle()
  advance(1)
  expect(mapId()).toBe(2)
  log.length = 0
  kill()
  engine.respawn()
  expect(log).toEqual(['end: gameOver or playerDeath', 'dialog: death', 'reset', 'respawn', 'map 1'])
})
