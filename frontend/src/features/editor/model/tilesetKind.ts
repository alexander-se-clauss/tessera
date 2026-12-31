import type { Tileset } from './types'

export type TilesetKind = 'background' | 'object'

/** Whether the tiles are painted or placed as objects. */
export function tilesetKind(tileset: Tileset): TilesetKind {
  return tileset.type === 'object' ? 'object' : 'background'
}
