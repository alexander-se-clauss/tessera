import { type CollisionMask, defaultHitbox, hitboxFromMask, MASK_SIZE, readMask, type SavedMask } from '../../model/tileCollision'
import type { TileType } from '../../model/types'
import type { TileHitbox } from './types'

export const MASK_PRESETS = [
  'full',
  'top',
  'bottom',
  'left',
  'right',
  'center',
  'cornerTl',
  'cornerTr',
  'cornerBl',
  'cornerBr',
  'notCornerTl',
  'notCornerTr',
  'notCornerBl',
  'notCornerBr',
  'custom',
] as const

export type MaskPreset = typeof MASK_PRESETS[number]

const NO_HITBOX: TileHitbox = { offsetX: 0, offsetY: 0, width: 0, height: 0 }

export function defaultHitboxForType(type: TileType, solid: boolean, tileWidth: number, tileHeight: number): TileHitbox {
  return solid ? defaultHitbox(type, tileWidth, tileHeight) : NO_HITBOX
}

/** The solid cells of a tile. Without a mask, they show the hitbox of a solid tile, for example of water. */
export function buildEffectiveMask(saved: SavedMask | null | undefined, solid: boolean, hitboxCells: CollisionMask | null = null) {
  return readMask(saved) ?? (solid ? hitboxCells ?? fullMask() : emptyMask())
}

export function emptyMask() {
  return Array.from({ length: MASK_SIZE }, () => Array.from({ length: MASK_SIZE }, () => false))
}

function fullMask() {
  return Array.from({ length: MASK_SIZE }, () => Array.from({ length: MASK_SIZE }, () => true))
}

export function presetCollisionMask(preset: Exclude<MaskPreset, 'custom'>) {
  const mask = emptyMask()
  if (preset === 'full') return fullMask()
  if (preset === 'top') {
    for (let y = 0; y < 8; y += 1) for (let x = 0; x < 16; x += 1) mask[y][x] = true
    return mask
  }
  if (preset === 'bottom') {
    for (let y = 8; y < 16; y += 1) for (let x = 0; x < 16; x += 1) mask[y][x] = true
    return mask
  }
  if (preset === 'left') {
    for (let y = 0; y < 16; y += 1) for (let x = 0; x < 8; x += 1) mask[y][x] = true
    return mask
  }
  if (preset === 'right') {
    for (let y = 0; y < 16; y += 1) for (let x = 8; x < 16; x += 1) mask[y][x] = true
    return mask
  }
  if (preset === 'cornerTl') {
    for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) mask[y][x] = true
    return mask
  }
  if (preset === 'cornerTr') {
    for (let y = 0; y < 8; y += 1) for (let x = 8; x < 16; x += 1) mask[y][x] = true
    return mask
  }
  if (preset === 'cornerBl') {
    for (let y = 8; y < 16; y += 1) for (let x = 0; x < 8; x += 1) mask[y][x] = true
    return mask
  }
  if (preset === 'cornerBr') {
    for (let y = 8; y < 16; y += 1) for (let x = 8; x < 16; x += 1) mask[y][x] = true
    return mask
  }
  if (preset === 'notCornerTl') {
    const next = fullMask()
    for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) next[y][x] = false
    return next
  }
  if (preset === 'notCornerTr') {
    const next = fullMask()
    for (let y = 0; y < 8; y += 1) for (let x = 8; x < 16; x += 1) next[y][x] = false
    return next
  }
  if (preset === 'notCornerBl') {
    const next = fullMask()
    for (let y = 8; y < 16; y += 1) for (let x = 0; x < 8; x += 1) next[y][x] = false
    return next
  }
  if (preset === 'notCornerBr') {
    const next = fullMask()
    for (let y = 8; y < 16; y += 1) for (let x = 8; x < 16; x += 1) next[y][x] = false
    return next
  }
  for (let y = 2; y < 14; y += 1) for (let x = 2; x < 14; x += 1) mask[y][x] = true
  return mask
}

export function customPreviewMask() {
  const mask = emptyMask()
  ;[
    [1, 2], [4, 1], [6, 5], [2, 7],
    [9, 3], [12, 6], [14, 2], [10, 9],
    [3, 10], [7, 12], [5, 14], [11, 13],
    [13, 10], [15, 15], [0, 12], [8, 7],
  ].forEach(([x, y]) => {
    mask[y][x] = true
  })
  return mask
}

export function cloneMask(mask: boolean[][]) {
  return mask.map((row) => [...row])
}

export function hasAnyCollision(mask: boolean[][]) {
  return mask.some((row) => row.some(Boolean))
}

/** In pixels of the tile, like the map and the preview read it. */
export function deriveHitboxFromMask(mask: boolean[][], tileWidth: number, tileHeight: number): TileHitbox {
  return hitboxFromMask(mask, tileWidth, tileHeight) ?? NO_HITBOX
}
