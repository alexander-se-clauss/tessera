import { useEffect, useMemo, useRef, useState } from 'react'
import type { ExtractedTile } from '../../../model/types'
import { resolveAnimationFrames } from '../animationFrames'
import type { GroupDraft, TileOverride } from '../types'

type AnimationFramesOptions = {
  activeOverride: TileOverride
  activeGroup: GroupDraft | null
  allTiles: ExtractedTile[]
  selectedTile: ExtractedTile | null
  selectedTileId: number | null
  onUpdateTileOverride: (tileId: number, groupId: string, updates: Partial<TileOverride>) => void
}

/** Animation frames of the selected tile, their changes and the preview. */
export function useAnimationFrames({ activeOverride, activeGroup, allTiles, selectedTile, selectedTileId, onUpdateTileOverride }: AnimationFramesOptions) {
  const animationFrames = useMemo(
    () => (selectedTile ? resolveAnimationFrames(selectedTile, activeOverride) : []),
    [activeOverride, selectedTile],
  )
  const [isAnimationPreviewing, setIsAnimationPreviewing] = useState(false)
  const [previewFrameIndex, setPreviewFrameIndex] = useState(0)
  const [selectedAnimationFrameIndex, setSelectedAnimationFrameIndex] = useState<number | null>(null)
  const previousAnimationFrameCountRef = useRef(0)

  useEffect(() => {
    if (!isAnimationPreviewing || animationFrames.length === 0) return undefined
    const interval = window.setInterval(() => {
      setPreviewFrameIndex((current) => (current + 1) % animationFrames.length)
    }, Math.max(20, Number(activeOverride.animationFrameDuration ?? 120)))
    return () => window.clearInterval(interval)
  }, [activeOverride.animationFrameDuration, animationFrames.length, isAnimationPreviewing])

  useEffect(() => {
    const previousCount = previousAnimationFrameCountRef.current
    previousAnimationFrameCountRef.current = animationFrames.length
    if (animationFrames.length === 0) {
      setIsAnimationPreviewing(false)
      setPreviewFrameIndex(0)
      setSelectedAnimationFrameIndex(null)
      return
    }
    setPreviewFrameIndex((current) => Math.min(current, animationFrames.length - 1))
    if (animationFrames.length > previousCount) {
      setSelectedAnimationFrameIndex(animationFrames.length - 1)
      return
    }
    setSelectedAnimationFrameIndex((current) => current == null ? 0 : Math.min(current, animationFrames.length - 1))
  }, [animationFrames.length])

  const removeAnimationFrame = (frameIndex: number) => {
    if (frameIndex === 0 || selectedTileId == null || !activeGroup) return
    onUpdateTileOverride(selectedTileId, activeGroup.id, {
      animationFrames: animationFrames.filter((_, index) => index !== frameIndex),
      animationFrameDuration: Number(activeOverride.animationFrameDuration ?? 120),
      animationLoop: true,
    })
  }

  const selectedAnimationFrame = selectedAnimationFrameIndex != null ? animationFrames[selectedAnimationFrameIndex] ?? null : null
  const displayedAnimationFrame = isAnimationPreviewing ? animationFrames[previewFrameIndex] ?? null : selectedAnimationFrame
  const displayedAnimationFrameTile = displayedAnimationFrame
    ? allTiles.find((tile) => tile.id === displayedAnimationFrame.tileId) ?? null
    : null
  const selectedAnimationFrameTile = selectedAnimationFrame ? allTiles.find((tile) => tile.id === selectedAnimationFrame.tileId) ?? null : null
  const displayedAnimationFrameOverride = displayedAnimationFrameTile
    ? (((activeGroup?.metadata.tileOverrides ?? {}) as Record<string, TileOverride>)[String(displayedAnimationFrameTile.id)] ?? {}) as TileOverride
    : {}

  return {
    animationFrames,
    isAnimationPreviewing,
    setIsAnimationPreviewing,
    previewFrameIndex,
    setPreviewFrameIndex,
    selectedAnimationFrameIndex,
    setSelectedAnimationFrameIndex,
    removeAnimationFrame,
    selectedAnimationFrameTile,
    displayedAnimationFrame,
    displayedAnimationFrameTile,
    displayedAnimationFrameOverride,
  }
}
