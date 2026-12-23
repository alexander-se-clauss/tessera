import AddIcon from '@mui/icons-material/Add'
import CloseIcon from '@mui/icons-material/Close'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import StopIcon from '@mui/icons-material/Stop'
import { Box, IconButton, TextField, Tooltip, Typography } from '@mui/material'
import type { ExtractedTile } from '../../../model/types'
import type { GroupDraft, TileOverride } from '../types'
import { TilePreviewImage } from './TilePreviewImage'
import { inspectorFieldSx, previewPatternSx } from './tilesetEditorStyles'
import { TILE_PREVIEW_EDITOR_SIZE } from './tilesetEditorConstants'
import type { useAnimationFrames } from './useAnimationFrames'

type AnimationTabProps = {
  allTiles: ExtractedTile[]
  selectedTileId: number
  activeGroup: GroupDraft
  activeOverride: TileOverride
  sourceImageUrl?: string
  tileWidth: number
  tileHeight: number
  animation: ReturnType<typeof useAnimationFrames>
  isPickingAnimationFrame: boolean
  onStartAnimationFramePick: () => void
  onUpdateTileOverride: (tileId: number, groupId: string, updates: Partial<TileOverride>) => void
}

/** Frames, frame duration and preview of the selected tile. */
export function AnimationTab({
  allTiles,
  selectedTileId,
  activeGroup,
  activeOverride,
  sourceImageUrl,
  tileWidth,
  tileHeight,
  animation,
  isPickingAnimationFrame,
  onStartAnimationFramePick,
  onUpdateTileOverride,
}: AnimationTabProps) {
  const {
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
    displayedAnimationFrame,
    displayedAnimationFrameTile,
    displayedAnimationFrameOverride,
  } = animation

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, overflowX: 'hidden' }}>
      <Box sx={{ width: '100%', minWidth: 0, border: '1px solid rgba(255,255,255,0.08)', p: 1.25, boxSizing: 'border-box', display: 'grid', placeItems: 'center', ...previewPatternSx }}>
        <Box sx={{ width: '100%', maxWidth: TILE_PREVIEW_EDITOR_SIZE, aspectRatio: '1 / 1', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
          {displayedAnimationFrameTile && displayedAnimationFrame ? (
            <TilePreviewImage
              tile={displayedAnimationFrameTile}
              tileWidth={tileWidth}
              tileHeight={tileHeight}
              size="100%"
              sourceImageUrl={sourceImageUrl}
              sourceOffsetX={(displayedAnimationFrameOverride.sourceOffsetX ?? 0) + Number(displayedAnimationFrame.x ?? 0)}
              sourceOffsetY={(displayedAnimationFrameOverride.sourceOffsetY ?? 0) + Number(displayedAnimationFrame.y ?? 0)}
              blockedColors={displayedAnimationFrameOverride.blockedColors ?? []}
              deletedPixels={displayedAnimationFrameOverride.deletedPixels ?? []}
            />
          ) : (
            <Typography sx={{ fontSize: 12, color: 'text.disabled' }}>No frame selected</Typography>
          )}
        </Box>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: '30px minmax(0, 1fr) 30px', gap: 0.75, alignItems: 'center', minWidth: 0 }}>
        <Tooltip title={isPickingAnimationFrame ? 'Click a tile on canvas' : 'Add frame'}>
          <IconButton
            onClick={onStartAnimationFramePick}
            sx={{
              width: 30,
              height: 30,
              borderRadius: '8px',
              border: isPickingAnimationFrame ? '1px solid rgba(55,138,221,0.55)' : '1px solid rgba(255,255,255,0.07)',
              bgcolor: isPickingAnimationFrame ? 'rgba(55,138,221,0.12)' : 'transparent',
              color: isPickingAnimationFrame ? '#378ADD' : '#8b949e',
              '&:hover': { bgcolor: isPickingAnimationFrame ? 'rgba(55,138,221,0.18)' : 'rgba(255,255,255,0.08)' },
            }}
          >
            <AddIcon sx={{ fontSize: 17 }} />
          </IconButton>
        </Tooltip>
        {animationFrames.length === 0 ? (
          <Box sx={{ border: '1px dashed rgba(255,255,255,0.10)', borderRadius: 1, px: 1, py: 0.8, bgcolor: 'rgba(255,255,255,0.018)', minWidth: 0 }}>
            <Typography sx={{ fontSize: 12, color: 'text.disabled' }}>Click + then select tiles from the canvas</Typography>
          </Box>
        ) : (
          <Box sx={{ display: 'flex', gap: '6px', minWidth: 0, overflowX: 'auto', py: 0.5, px: 0.25 }}>
            {animationFrames.map((frame, frameIndex) => {
              const frameTile = allTiles.find((tile) => tile.id === frame.tileId || tile.index === frame.tileIndex)
              const frameOverride = frameTile
                ? (((activeGroup.metadata.tileOverrides ?? {}) as Record<string, TileOverride>)[String(frameTile.id)] ?? {}) as TileOverride
                : {}
              const isPreviewFrame = isAnimationPreviewing && frameIndex === previewFrameIndex
              const isSelectedFrame = selectedAnimationFrameIndex === frameIndex
              const isBaseFrame = frameIndex === 0
              return (
                <Box
                  key={`${frame.tileId}-${frameIndex}`}
                  onClick={() => setSelectedAnimationFrameIndex(frameIndex)}
                  sx={{
                    position: 'relative',
                    flex: '0 0 auto',
                    width: 44,
                    height: 44,
                    display: 'grid',
                    placeItems: 'center',
                    p: 0.55,
                    border: isPreviewFrame
                      ? '1px solid rgba(246,196,83,0.82)'
                      : isSelectedFrame
                        ? '1px solid rgba(55,138,221,0.72)'
                        : '1px solid rgba(255,255,255,0.08)',
                    borderRadius: 1,
                    bgcolor: isPreviewFrame
                      ? 'rgba(246,196,83,0.13)'
                      : isSelectedFrame
                        ? 'rgba(55,138,221,0.10)'
                        : 'rgba(255,255,255,0.03)',
                    boxShadow: isPreviewFrame ? '0 0 0 2px rgba(246,196,83,0.10)' : 'none',
                    cursor: 'pointer',
                    '&:hover .frame-delete': { opacity: isBaseFrame ? 0 : 1 },
                  }}
                >
                  {!isBaseFrame ? (
                    <IconButton
                      className="frame-delete"
                      onClick={(event) => {
                        event.stopPropagation()
                        setIsAnimationPreviewing(false)
                        removeAnimationFrame(frameIndex)
                      }}
                      sx={{
                        position: 'absolute',
                        top: -6,
                        right: -6,
                        width: 18,
                        height: 18,
                        opacity: 0,
                        borderRadius: '999px',
                        bgcolor: 'rgba(226,75,74,0.18)',
                        color: '#E24B4A',
                        transition: 'opacity 120ms ease',
                        '&:hover': { bgcolor: 'rgba(226,75,74,0.28)' },
                      }}
                    >
                      <CloseIcon sx={{ fontSize: 11 }} />
                    </IconButton>
                  ) : null}
                  {frameTile ? (
                    <TilePreviewImage
                      tile={frameTile}
                      tileWidth={tileWidth}
                      tileHeight={tileHeight}
                      size={32}
                      sourceImageUrl={sourceImageUrl}
                      sourceOffsetX={(frameOverride.sourceOffsetX ?? 0) + Number(frame.x ?? 0)}
                      sourceOffsetY={(frameOverride.sourceOffsetY ?? 0) + Number(frame.y ?? 0)}
                      blockedColors={frameOverride.blockedColors ?? []}
                      deletedPixels={frameOverride.deletedPixels ?? []}
                      sx={{ border: '1px solid rgba(255,255,255,0.12)', borderRadius: '4px', bgcolor: '#0d0d0d' }}
                    />
                  ) : (
                    <Box sx={{ width: 32, height: 32, border: '1px solid rgba(255,255,255,0.10)', borderRadius: '4px', bgcolor: 'rgba(255,255,255,0.035)' }} />
                  )}
                </Box>
              )
            })}
          </Box>
        )}
        <Tooltip title={isAnimationPreviewing ? 'Stop preview' : 'Preview animation'}>
          <span>
            <IconButton
              disabled={animationFrames.length === 0}
              onClick={() => {
                if (animationFrames.length === 0) return
                setIsAnimationPreviewing((current) => {
                  if (!current) setPreviewFrameIndex(0)
                  return !current
                })
              }}
              sx={{
                width: 30,
                height: 30,
                borderRadius: '8px',
                border: isAnimationPreviewing ? '1px solid rgba(226,75,74,0.55)' : '1px solid rgba(55,138,221,0.45)',
                bgcolor: animationFrames.length === 0 ? 'transparent' : isAnimationPreviewing ? 'rgba(226,75,74,0.12)' : 'rgba(55,138,221,0.10)',
                color: animationFrames.length === 0 ? 'rgba(255,255,255,0.22)' : isAnimationPreviewing ? '#E24B4A' : '#378ADD',
                '&:hover': {
                  bgcolor: animationFrames.length === 0 ? 'transparent' : isAnimationPreviewing ? 'rgba(226,75,74,0.20)' : 'rgba(55,138,221,0.16)',
                },
              }}
            >
              {isAnimationPreviewing ? <StopIcon sx={{ fontSize: 17 }} /> : <PlayArrowIcon sx={{ fontSize: 17 }} />}
            </IconButton>
          </span>
        </Tooltip>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: '58px 58px minmax(0, 1fr)', gap: 0.75, alignItems: 'end', minWidth: 0 }}>
        {selectedAnimationFrame && selectedAnimationFrameIndex != null ? (
          <>
          <TextField
            label="X"
            variant="standard"
            size="small"
            type="number"
            value={Number(selectedAnimationFrame.x ?? 0)}
            onChange={(event) => updateAnimationFrame(selectedAnimationFrameIndex, { x: Number(event.target.value) || 0 })}
            sx={inspectorFieldSx}
          />
          <TextField
            label="Y"
            variant="standard"
            size="small"
            type="number"
            value={Number(selectedAnimationFrame.y ?? 0)}
            onChange={(event) => updateAnimationFrame(selectedAnimationFrameIndex, { y: Number(event.target.value) || 0 })}
            sx={inspectorFieldSx}
          />
          </>
        ) : (
          <>
            <Box />
            <Box />
          </>
        )}
        <TextField
          label="Frame duration (ms)"
          variant="standard"
          size="small"
          type="number"
          value={Number(activeOverride.animationFrameDuration ?? 120)}
          onChange={(event) => onUpdateTileOverride(selectedTileId, activeGroup.id, { animationFrameDuration: Math.max(20, Number(event.target.value) || 120), animationLoop: true })}
          sx={inspectorFieldSx}
        />
      </Box>
    </Box>
  )
}
