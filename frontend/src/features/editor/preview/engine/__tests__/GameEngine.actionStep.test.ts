// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { makeMap } from '../../../__tests__/harness/fixtures'
import type { ResolvedVisualStep } from '../../../model/spriteActions'
import { createEngine } from './harness/createEngine'

const frame = { col: 0, row: 0, spanX: 1, spanY: 1, offsetX: 0, offsetY: 0, duration: 100 }

/** Art of the sprite itself, 20 px above and 10 px to the left of the player. */
const STEP: ResolvedVisualStep = {
  id: 's', duration: 100, body: null,
  parts: [{ spriteId: null, frame, x: -10, y: -20, mirrorX: false, order: 'front' }],
}

it('moves held art with the player and the camera, and keeps it out of the HUD', () => {
  const game = createEngine({ map: makeMap(1, 'Large', { width: 30, height: 30 }), spawn: { x: 20, y: 20 } })
  game.advance(0.02)
  const [{ x, y }] = game.drawn()
  const box = { ...game.player.collisionBox }

  game.player.actionStep = STEP
  const ctx = game.engine['ctx']
  const calls: string[] = []
  vi.spyOn(ctx, 'rect').mockImplementation((...area) => { calls.push(`rect ${area.join(' ')}`) })
  vi.spyOn(ctx, 'clip').mockImplementation(() => { calls.push('clip') })
  expect(game.drawn()).toEqual([{ name: 'player', x, y }, { name: 'player', x: x - 10, y: y - 20 }])
  // Below the HUD, which moves the origin by 16 px.
  expect(calls).toEqual(['rect 0 0 160 128', 'clip'])
  expect(game.player.collisionBox).toEqual(box)

  game.player.actionStep = null
  expect(game.drawn()).toEqual([{ name: 'player', x, y }])
})
