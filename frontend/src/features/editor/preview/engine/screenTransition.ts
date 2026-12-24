import type { ScreenTransition } from './types'

export function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t
}

/** Upper left corner of the new map in the pixel coordinates of the old one. */
export function newMapOrigin({ direction, fromMap }: Pick<ScreenTransition, 'direction' | 'fromMap'>): { x: number; y: number } {
  const fromW = fromMap.width * fromMap.tileWidth
  const fromH = fromMap.height * fromMap.tileHeight
  switch (direction) {
    case 'east':
      return { x: fromW, y: 0 }
    case 'west':
      return { x: -fromW, y: 0 }
    case 'south':
      return { x: 0, y: fromH }
    case 'north':
      return { x: 0, y: -fromH }
  }
}
