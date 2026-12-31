import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import { Box, IconButton, Tooltip } from '@mui/material'
import { useEffect, useMemo, useRef, useState } from 'react'
import { drawPlacedFrame } from '../../../model/actionDrawing'
import { getSpriteFrameSourceRect, type SpriteDefinition } from '../../../model/sprite'
import type { PlacedFrame, SpriteAction } from '../../../model/spriteActions'
import { effectFrames, effectOrigin, type VisualEffect } from '../../../model/visualEffects'
import { useActorImages } from '../../../sprites/hooks/useActorImages'
import { fitScale } from '../../../sprites/utils/frameGeometry'
import type { EffectTarget } from './DestructionEffectFields'
import { TilePreviewImage } from './TilePreviewImage'
import { previewPatternSx } from './tilesetEditorStyles'

const AREA = { width: 220, height: 112 }
/** How long nothing is shown after the last frame, so that the end can be seen. */
const END_PAUSE = 400
const NO_ACTIONS: SpriteAction[] = []
const NO_SPRITES: SpriteDefinition[] = []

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
export function EffectPreview({ effect, sprite, target: { tile, tileWidth, tileHeight, settings } }: { effect: VisualEffect; sprite: SpriteDefinition; target: EffectTarget }) {
  const { stateId, offsetX, offsetY } = effect
  const { baseFrameWidth, baseFrameHeight } = sprite
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const frames = useMemo(() => effectFrames(sprite, stateId), [sprite, stateId])
  const { index, play } = usePlayOnce(frames)
  const image = useActorImages(sprite.imageUrl, sprite.blockedColors, NO_ACTIONS, NO_SPRITES)?.sprite

  /** Contains the tile, whose upper left corner is 0,0, and all frames. */
  const { left, top, width, height, origin } = useMemo(() => {
    const centered = effectOrigin({ x: 0, y: 0, width: tileWidth, height: tileHeight }, { baseFrameWidth, baseFrameHeight })
    const origin = { x: centered.x + offsetX, y: centered.y + offsetY }
    const areas = [{ x: 0, y: 0, width: tileWidth, height: tileHeight }, ...frames.map(({ frame, x, y }) => {
      const size = getSpriteFrameSourceRect(frame, baseFrameWidth, baseFrameHeight)
      return { x: origin.x + x, y: origin.y + y, width: size.width, height: size.height }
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
    if (image && placed) drawPlacedFrame(ctx, image, placed, { width: baseFrameWidth, height: baseFrameHeight }, { x: origin.x - left, y: origin.y - top })
  }, [baseFrameHeight, baseFrameWidth, frames, height, image, index, left, origin, top, width])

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
