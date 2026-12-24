import { Camera } from './Camera'
import type { PlayerEntity } from './PlayerEntity'
import type { LoadedMap, ScreenTransition, ScreenTransitionDirection } from './types'

const DURATION_MS = 320

export function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t
}

type Position = { x: number; y: number }
type Size = { w: number; h: number }

type TransitionStart = {
  direction: ScreenTransitionDirection
  fromMap: LoadedMap
  toMap: LoadedMap
  /** Position of the collision box on the new map. */
  entry: Position
  player: Pick<PlayerEntity, 'centerX' | 'centerY' | 'collisionX' | 'collisionY'>
  /** The last view of the old map. */
  camera: Pick<Camera, 'x' | 'y' | 'viewportW' | 'viewportH'>
}

/** The camera moves from its last view of the old map to its first view of the new one. */
export function startTransition({ direction, fromMap, toMap, entry, player, camera }: TransitionStart): ScreenTransition {
  const origin = newMapOrigin(direction, fromMap, toMap, { w: camera.viewportW, h: camera.viewportH })
  const mapSize = pixelSize(toMap)
  const entryCamera = new Camera(camera.viewportW, camera.viewportH)
  entryCamera.follow(player.centerX - player.collisionX + entry.x, player.centerY - player.collisionY + entry.y, mapSize.w, mapSize.h)
  return {
    direction,
    fromMap,
    toMap,
    origin,
    cameraFrom: { x: camera.x, y: camera.y },
    cameraTo: { x: origin.x + entryCamera.x, y: origin.y + entryCamera.y },
    playerEntryX: entry.x,
    playerEntryY: entry.y,
    playerStartX: player.collisionX,
    playerStartY: player.collisionY,
    progress: 0,
    duration: DURATION_MS,
    elapsed: 0,
  }
}

/** Continues the transition. Returns whether it is complete. */
export function advanceTransition(transition: ScreenTransition, dt: number): boolean {
  transition.elapsed += dt * 1000
  transition.progress = Math.min(1, transition.elapsed / transition.duration)
  return transition.progress >= 1
}

/** Where the camera is now, in the pixel coordinates of the old map. */
export function transitionCamera({ cameraFrom, cameraTo, progress }: ScreenTransition): Position {
  return between(cameraFrom, cameraTo, progress)
}

/** Where the collision box of the player is now, in the pixel coordinates of the old map. */
export function transitionPlayerPosition({ playerStartX, playerStartY, playerEntryX, playerEntryY, origin, progress }: ScreenTransition): Position {
  return between({ x: playerStartX, y: playerStartY }, { x: playerEntryX + origin.x, y: playerEntryY + origin.y }, progress)
}

function between(from: Position, to: Position, progress: number): Position {
  const eased = easeInOut(progress)
  return { x: from.x + (to.x - from.x) * eased, y: from.y + (to.y - from.y) * eased }
}

/**
 * Upper left corner of the new map in the pixel coordinates of the old one. The new map is next to the old one,
 * but always at least one viewport away, so that it is not visible beside a small map before the slide begins.
 */
function newMapOrigin(direction: ScreenTransitionDirection, fromMap: LoadedMap, toMap: LoadedMap, viewport: Size): Position {
  const from = pixelSize(fromMap)
  const to = pixelSize(toMap)
  switch (direction) {
    case 'east':
      return { x: Math.max(from.w, viewport.w), y: 0 }
    case 'west':
      return { x: -Math.max(to.w, viewport.w), y: 0 }
    case 'south':
      return { x: 0, y: Math.max(from.h, viewport.h) }
    case 'north':
      return { x: 0, y: -Math.max(to.h, viewport.h) }
  }
}

function pixelSize(map: LoadedMap): Size {
  return { w: map.width * map.tileWidth, h: map.height * map.tileHeight }
}
