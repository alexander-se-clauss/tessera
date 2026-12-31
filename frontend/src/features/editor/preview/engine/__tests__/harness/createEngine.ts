import { drawHud, hudValues } from '../../hud'
import { mapOverview } from '../../mapOverview'
import { drawPauseMenu } from '../../pauseMenuDrawing'
import { buildEngine, type EngineOptions } from './buildEngine'
import { pixelCanvas } from './pixelCanvas'

export { groupMap, TILE, withTestRules } from './buildEngine'

/**
 * An engine that is not started: `advance` and `render` replace the animation frames.
 * It hands out internals of the engine. New tests use `startScenario` where it is sufficient.
 */
export function createEngine(options: EngineOptions = {}) {
  const { mapGroups = [], maps = [], hudIcons, hudOptions } = options
  const { engine, request, press, release, drawn } = buildEngine(options)
  return {
    engine,
    request,
    player: engine['player'],
    state: engine['playerState'],
    press,
    release,
    tap: (name: string) => { press(name); release(name) },
    /** Runs the game for some time, in frames of at most 20 ms. */
    advance: (seconds: number) => {
      for (let rest = seconds; rest > 1e-9; rest -= 0.02) engine['update'](Math.min(rest, 0.02))
    },
    /** Waits until all requests are answered. */
    settle: () => new Promise((resolve) => setTimeout(resolve, 0)),
    mapId: () => engine['map'].id,
    find: (id: string) => engine['map'].objects.find((object) => object.id === id)!,
    /** The pixels of the HUD right now. */
    hud: () => {
      const canvas = pixelCanvas(160, 16)
      drawHud(canvas.ctx, hudValues(engine['playerState'], engine['map'], mapGroups, engine['menu'].items.usableSlots), hudIcons, hudOptions)
      return canvas
    },
    /** The pixels of the open menu right now. */
    menuPixels: () => {
      const canvas = pixelCanvas()
      const state = engine['playerState']
      drawPauseMenu(canvas.ctx, engine['menu'], hudValues(state, engine['map'], mapGroups, engine['menu'].items.usableSlots), mapOverview(engine['map'], mapGroups, maps, state), hudIcons)
      return canvas
    },
    /** Everything visible on the canvas below the HUD, in drawing order. */
    drawn: () => {
      engine['render']()
      return drawn().map((item) => ({ ...item, y: item.y - 16 }))
    },
  }
}

