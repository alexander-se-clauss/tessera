import type { TileType } from '../../model/types'
import type { TileHitbox, TileOverride } from './types'

/** Masks always have 16x16 cells, whatever the tile size of the tileset is. */
const TILE_SIZE = 16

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

export function defaultHitboxForType(type: TileType, solid: boolean): TileHitbox {
  if (!solid) return { offsetX: 0, offsetY: 0, width: 0, height: 0 }
  if (type === 'wall') return { offsetX: 0, offsetY: 0, width: 16, height: 16 }
  if (type === 'water') return { offsetX: 0, offsetY: 12, width: 16, height: 4 }
  if (type === 'object') return { offsetX: 2, offsetY: 6, width: 12, height: 10 }
  return { offsetX: 0, offsetY: 0, width: 16, height: 16 }
}

export function tileOverrideCollisionMask(override: TileOverride) {
  return override.collisionMask ?? null
}

export function buildEffectiveMask(overrideMask: boolean[][] | null, solid: boolean) {
  if (overrideMask) return normalizeMask(overrideMask)
  return solid ? fullMask() : emptyMask()
}

export function emptyMask() {
  return Array.from({ length: TILE_SIZE }, () => Array.from({ length: TILE_SIZE }, () => false))
}

function fullMask() {
  return Array.from({ length: TILE_SIZE }, () => Array.from({ length: TILE_SIZE }, () => true))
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

function normalizeMask(mask: boolean[][]) {
  return Array.from({ length: TILE_SIZE }, (_, y) =>
    Array.from({ length: TILE_SIZE }, (_, x) => Boolean(mask[y]?.[x])),
  )
}

export function cloneMask(mask: boolean[][]) {
  return mask.map((row) => [...row])
}

export function hasAnyCollision(mask: boolean[][]) {
  return mask.some((row) => row.some(Boolean))
}

export function deriveHitboxFromMask(mask: boolean[][]): TileHitbox {
  let minX = TILE_SIZE
  let minY = TILE_SIZE
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < TILE_SIZE; y += 1) {
    for (let x = 0; x < TILE_SIZE; x += 1) {
      if (!mask[y][x]) continue
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
    }
  }
  if (maxX === -1 || maxY === -1) {
    return { offsetX: 0, offsetY: 0, width: 0, height: 0 }
  }
  return {
    offsetX: minX,
    offsetY: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  }
}
