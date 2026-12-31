import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import { Box, IconButton, Tooltip } from '@mui/material'
import { useEffect, useMemo, useRef, useState } from 'react'
import { drawFrame, frameBounds } from '../../../model/actionDrawing'
import type { SpriteDefinition } from '../../../model/sprite'
import type { PlacedFrame } from '../../../model/spritePlacement'
import { effectFrames, effectOrigin, type VisualEffect } from '../../../model/visualEffects'
import { useActorImages } from '../../../sprites/hooks/useActorImages'
import { fitScale } from '../../../sprites/utils/frameGeometry'
import type { EffectTarget } from './DestructionEffectFields'
import { TilePreviewImage } from './TilePreviewImage'
import { previewPatternSx } from './tilesetEditorStyles'

const AREA = { width: 220, height: 112 }
/** How long nothing is shown after the last frame, so that the end can be seen. */
const END_PAUSE = 400

/** Plays the frames once, each for its duration. Null while it does not play. After the last frame, the index is their number. */
function usePlayOnce(frames: PlacedFrame[]) {
  const [index, setIndex] = useState<number | null>(null)
  const duration = index === null ? null : frames[index]?.frame.duration ?? END_PAUSE
  useEffect(() => {
    if (index === null || duration === null) return
    const timer = setTimeout(() => setIndex(index < frames.length ? index + 1 : null), duration)
    return () => clearTimeout(timer)
  }, [duration, frames.length, index])
  return { index, play: () => setIndex(0) }
}

/** The effect on its tile, with the same frames and at the same place as in the game. Shows the first frame while it does not play. */
export function EffectPreview({ effect, sprite, sprites, target: { tile, tileWidth, tileHeight, settings } }: { effect: VisualEffect; sprite: SpriteDefinition; /** All sprites of the project, for the parts of the frames. */ sprites: SpriteDefinition[]; target: EffectTarget }) {
  const { stateId, offsetX, offsetY } = effect
  const { baseFrameWidth, baseFrameHeight } = sprite
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const frames = useMemo(() => effectFrames(sprite, stateId), [sprite, stateId])
  const { index, play } = usePlayOnce(frames)
  const partSpriteIds = useMemo(() => frames.flatMap(({ parts = [] }) => parts.flatMap(({ spriteId }) => spriteId ?? [])), [frames])
  const images = useActorImages(sprite.imageUrl, sprite.blockedColors, partSpriteIds, sprites)

  /** Contains the tile, whose upper left corner is 0,0, and all frames. */
  const { left, top, width, height, origin } = useMemo(() => {
    const centered = effectOrigin({ x: 0, y: 0, width: tileWidth, height: tileHeight }, { baseFrameWidth, baseFrameHeight })
    const origin = { x: centered.x + offsetX, y: centered.y + offsetY }
    const areas = [{ x: 0, y: 0, width: tileWidth, height: tileHeight }, ...frames.map((placed) => {
      const bounds = frameBounds(placed, { width: baseFrameWidth, height: baseFrameHeight })
      return { ...bounds, x: origin.x + bounds.x, y: origin.y + bounds.y }
    })]
    const left = Math.min(...areas.map(({ x }) => x))
    const top = Math.min(...areas.map(({ y }) => y))
    return { left, top, origin, width: Math.max(...areas.map((area) => area.x + area.width)) - left, height: Math.max(...areas.map((area) => area.y + area.height)) - top }
  }, [baseFrameHeight, baseFrameWidth, frames, offsetX, offsetY, tileHeight, tileWidth])
  const scale = fitScale({ width, height }, AREA, 4)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    canvas.width = width
    canvas.height = height
    ctx.clearRect(0, 0, width, height)
    const placed = frames[index ?? 0]
    if (images && placed) drawFrame(ctx, placed, { images, baseFrame: { width: baseFrameWidth, height: baseFrameHeight }, origin: { x: origin.x - left, y: origin.y - top } })
  }, [baseFrameHeight, baseFrameWidth, frames, height, images, index, left, origin, top, width])

  return (
    <Box sx={{ position: 'relative', height: AREA.height + 24, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '10px', overflow: 'hidden', ...previewPatternSx }}>
      <Box sx={{ position: 'relative', width: width * scale, height: height * scale }}>
        <TilePreviewImage
          tile={tile} tileWidth={tileWidth} tileHeight={tileHeight} size="auto" blockedColors={settings.blockedColors} deletedPixels={settings.deletedPixels}
          sx={{ position: 'absolute', left: -left * scale, top: -top * scale, width: tileWidth * scale, height: tileHeight * scale, opacity: 0.45 }}
        />
        <canvas ref={canvasRef} role="img" aria-label="Destruction effect" style={{ position: 'absolute', inset: 0, width: width * scale, height: height * scale, imageRendering: 'pixelated' }} />
      </Box>
      <Tooltip title="Play effect">
        <span style={{ position: 'absolute', left: 8, bottom: 8 }}>
          <IconButton size="small" onClick={play} disabled={index !== null} sx={{ width: 28, height: 28, color: '#5d9eff', bgcolor: 'rgba(15,20,28,0.72)' }}>
            <PlayArrowIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </span>
      </Tooltip>
    </Box>
  )
}
