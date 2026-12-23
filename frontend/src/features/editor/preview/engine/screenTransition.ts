import type { LoadedMap, ScreenTransitionDirection } from './types'

export function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t
}

type Size = { w: number; h: number }

/**
 * Upper left corner of the new map in the pixel coordinates of the old one. The new map is next to the old one,
 * but always at least one viewport away, so that it is not visible beside a small map before the slide begins.
 */
export function newMapOrigin(direction: ScreenTransitionDirection, fromMap: LoadedMap, toMap: LoadedMap, viewport: Size): { x: number; y: number } {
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
