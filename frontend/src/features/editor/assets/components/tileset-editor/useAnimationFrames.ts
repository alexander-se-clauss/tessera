import { useEffect, useMemo, useRef, useState } from 'react'
import type { ExtractedTile } from '../../../model/types'
import type { AnimationFrameRef, GroupDraft, TileOverride } from '../types'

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
  const animationFrames = useMemo<AnimationFrameRef[]>(() => {
    if (!selectedTile) return []
    const baseFrame: AnimationFrameRef = { tileId: selectedTile.id, tileIndex: selectedTile.index, x: 0, y: 0 }
    if (activeOverride.animationFrames?.length) {
      const storedFrames = activeOverride.animationFrames
      return storedFrames[0]?.tileId === selectedTile.id
        ? storedFrames
        : [baseFrame, ...storedFrames.filter((frame) => frame.tileId !== selectedTile.id)]
    }
    const legacyFrameIds = activeOverride.animationFrameTileIds ?? []
    const frameIds = legacyFrameIds.includes(selectedTile.id) ? legacyFrameIds : [selectedTile.id, ...legacyFrameIds]
    return frameIds
      .map((tileId) => {
        const tile = allTiles.find((candidate) => candidate.id === tileId)
        return tile ? { tileId, tileIndex: tile.index, x: 0, y: 0 } : null
      })
      .filter((frame): frame is AnimationFrameRef => frame != null)
  }, [activeOverride.animationFrameTileIds, activeOverride.animationFrames, allTiles, selectedTile])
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

  const writeAnimationFrames = (frames: AnimationFrameRef[]) => {
    if (selectedTileId == null || !activeGroup || !selectedTile) return
    const baseFrame: AnimationFrameRef = { tileId: selectedTile.id, tileIndex: selectedTile.index, x: frames[0]?.x ?? 0, y: frames[0]?.y ?? 0 }
    const normalizedFrames = [
      baseFrame,
      ...frames.filter((frame, index) => index > 0 && frame.tileId !== selectedTile.id),
    ]
    onUpdateTileOverride(selectedTileId, activeGroup.id, {
      animationFrames: normalizedFrames,
      animationFrameTileIds: normalizedFrames.map((frame) => frame.tileId),
      animationFrameDuration: Number(activeOverride.animationFrameDuration ?? 120),
      animationLoop: normalizedFrames.length > 0 ? true : undefined,
    })
  }

  const updateAnimationFrame = (frameIndex: number, updates: Partial<AnimationFrameRef>) => {
    writeAnimationFrames(animationFrames.map((frame, index) => (index === frameIndex ? { ...frame, ...updates } : frame)))
  }

  const removeAnimationFrame = (frameIndex: number) => {
    if (frameIndex === 0) return
    writeAnimationFrames(animationFrames.filter((_, index) => index !== frameIndex))
  }

  const selectedAnimationFrame = selectedAnimationFrameIndex != null ? animationFrames[selectedAnimationFrameIndex] ?? null : null
  const displayedAnimationFrame = isAnimationPreviewing ? animationFrames[previewFrameIndex] ?? null : selectedAnimationFrame
  const displayedAnimationFrameTile = displayedAnimationFrame
    ? allTiles.find((tile) => tile.id === displayedAnimationFrame.tileId) ?? null
    : null
  const selectedAnimationFrameTile = selectedAnimationFrame ? allTiles.find((tile) => tile.id === selectedAnimationFrame.tileId) : null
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
    updateAnimationFrame,
    removeAnimationFrame,
    selectedAnimationFrame,
    /** Moving a frame moves its region on the source image, which is only known for a tile that was just imported. */
    canMoveFrame: Boolean(selectedAnimationFrameTile?.source),
    displayedAnimationFrame,
    displayedAnimationFrameTile,
    displayedAnimationFrameOverride,
  }
}
