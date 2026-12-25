import { useEffect, useMemo, useState } from 'react'
import { maskFromHitbox, readMask, savedHitbox } from '../../../model/tileCollision'
import type { TileType } from '../../../model/types'
import {
  buildEffectiveMask,
  cloneMask,
  defaultHitboxForType,
  deriveHitboxFromMask,
  emptyMask,
  hasAnyCollision,
  MASK_PRESETS,
  presetCollisionMask,
  type MaskPreset,
} from '../collisionMask'
import type { GroupDraft, TileOverride } from '../types'

type CollisionMaskOptions = {
  activeOverride: TileOverride
  activeGroup: GroupDraft | null
  selectedTileId: number | null
  effectiveType: TileType
  effectiveSolid: boolean
  tileWidth: number
  tileHeight: number
  onUpdateTileOverride: (tileId: number, groupId: string, updates: Partial<TileOverride>) => void
}

/** Collision mask of the selected tile and its changes. */
export function useCollisionMask({ activeOverride, activeGroup, selectedTileId, effectiveType, effectiveSolid, tileWidth, tileHeight, onUpdateTileOverride }: CollisionMaskOptions) {
  const [selectedPreset, setSelectedPreset] = useState<MaskPreset>('full')
  const [dragPaint, setDragPaint] = useState<{
    anchorX: number
    anchorY: number
    mode: 'fill' | 'erase'
  } | null>(null)
  const mask = useMemo(() => {
    // A placed object always blocks its whole cells.
    const hitbox = effectiveType === 'object' ? null : savedHitbox(activeOverride, { tileWidth, tileHeight })
    return buildEffectiveMask(activeOverride.collisionMask, effectiveSolid, hitbox && maskFromHitbox(hitbox, tileWidth, tileHeight))
  }, [activeOverride, effectiveSolid, effectiveType, tileWidth, tileHeight])
  const collisionMode = readMask(activeOverride.collisionMask) ? 'custom' : effectiveSolid ? 'solid' : 'nonSolid'

  useEffect(() => {
    const storedMask = readMask(activeOverride.collisionMask)
    if (!storedMask) {
      setSelectedPreset('full')
      return
    }
    const matched = (MASK_PRESETS.filter((p) => p !== 'custom') as Exclude<MaskPreset, 'custom'>[]).find((p) => {
      const pm = presetCollisionMask(p)
      return pm.every((row, y) => row.every((v, x) => v === storedMask[y][x]))
    })
    setSelectedPreset(matched ?? 'custom')
  }, [activeOverride.collisionMask, selectedTileId])

  useEffect(() => {
    if (!dragPaint) return
    const stopDragging = () => setDragPaint(null)
    window.addEventListener('mouseup', stopDragging)
    return () => window.removeEventListener('mouseup', stopDragging)
  }, [dragPaint])

  const applyPreset = (preset: MaskPreset) => {
    if (selectedTileId == null || !activeGroup) return
    if (preset === 'custom') {
      setSelectedPreset('custom')
      const nextMask = emptyMask()
      onUpdateTileOverride(selectedTileId, activeGroup.id, {
        solid: false,
        collisionMask: nextMask,
        hitbox: deriveHitboxFromMask(nextMask, tileWidth, tileHeight),
      })
      return
    }
    setSelectedPreset(preset)
    const nextMask = presetCollisionMask(preset)
    const nextSolid = hasAnyCollision(nextMask)
    onUpdateTileOverride(selectedTileId, activeGroup.id, {
      solid: nextSolid,
      collisionMask: nextMask,
      hitbox: deriveHitboxFromMask(nextMask, tileWidth, tileHeight),
    })
  }

  const applyRectangle = (anchorX: number, anchorY: number, targetX: number, targetY: number, mode: 'fill' | 'erase') => {
    if (selectedTileId == null || !activeGroup) return
    setSelectedPreset('custom')
    const nextMask = cloneMask(mask)
    const minX = Math.min(anchorX, targetX)
    const maxX = Math.max(anchorX, targetX)
    const minY = Math.min(anchorY, targetY)
    const maxY = Math.max(anchorY, targetY)

    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        nextMask[y][x] = mode === 'fill'
      }
    }

    onUpdateTileOverride(selectedTileId, activeGroup.id, {
      solid: hasAnyCollision(nextMask),
      collisionMask: nextMask,
      hitbox: deriveHitboxFromMask(nextMask, tileWidth, tileHeight),
    })
  }

  const handleCollisionModeChange = (mode: 'solid' | 'nonSolid' | 'custom') => {
    if (selectedTileId == null || !activeGroup) return

    if (mode === 'solid') {
      onUpdateTileOverride(selectedTileId, activeGroup.id, {
        solid: true,
        collisionMask: undefined,
        hitbox: defaultHitboxForType(effectiveType, true, tileWidth, tileHeight),
      })
      return
    }

    if (mode === 'nonSolid') {
      onUpdateTileOverride(selectedTileId, activeGroup.id, {
        solid: false,
        collisionMask: undefined,
        hitbox: defaultHitboxForType(effectiveType, false, tileWidth, tileHeight),
      })
      return
    }

    setSelectedPreset('custom')
    const nextMask = emptyMask()
    onUpdateTileOverride(selectedTileId, activeGroup.id, {
      solid: false,
      collisionMask: nextMask,
      hitbox: deriveHitboxFromMask(nextMask, tileWidth, tileHeight),
    })
  }

  return { mask, collisionMode, selectedPreset, dragPaint, setDragPaint, applyPreset, applyRectangle, handleCollisionModeChange }
}
