import { expect, it, onTestFinished, vi } from 'vitest'
import { makeMap } from '../../../__tests__/harness/fixtures'
import { createEngine } from './harness/createEngine'

it('shows the player but does not move in the first frame when it is paused immediately', () => {
  const frames: FrameRequestCallback[] = []
  const request = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => frames.push(callback))
  onTestFinished(() => request.mockRestore())
  const { engine, player, press, drawn } = createEngine({ map: makeMap(1, 'Test', { width: 40, height: 40 }), spawn: { x: 20, y: 20 } })
  engine.start()
  engine.pause()
  press('d')
  const x = player.pixelX
  frames[0](performance.now() + 50)

  expect(player.pixelX).toBe(x)
  // The middle of the area below the HUD
  expect(drawn()).toEqual([{ name: 'player', x: 72, y: 56 }])
})
