import GridOnRoundedIcon from '@mui/icons-material/GridOnRounded'
import { Box, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { PreviewArea, PreviewButton } from '../../sprites/components/inspector/PreviewArea'
import { CollisionBoxHandles } from './CollisionBoxHandles'
import type { CollisionArea } from './actorForm'
import { previewArea } from './spriteOptions'
import { SpriteFrameCanvas } from './SpriteFrameCanvas'
import type { SpriteFrameSource } from './types'

const AXIS = '1px dashed rgba(93,158,255,0.35)'

type ActorPreviewPanelProps = {
  frame: SpriteFrameSource | null
  /** All frames that are shown here one after the other. By default, only this one. */
  allFrames?: SpriteFrameSource[]
  collisionBox: CollisionArea
  showGrid: boolean
  onToggleGrid: () => void
  onResizeBox: (box: CollisionArea) => void
  /** More buttons in front of the one for the grid. */
  controls?: ReactNode
}

/** A player or an enemy with its collision box. Both are measured from the origin. */
export function ActorPreviewPanel({ frame, allFrames = frame ? [frame] : [], collisionBox, showGrid, onToggleGrid, onResizeBox, controls }: ActorPreviewPanelProps) {
  const { width, height, scale } = previewArea(allFrames)
  return (
    <PreviewArea
      height={384}
      controls={(
        <>
          <Typography sx={{ fontSize: 12, lineHeight: '24px', color: 'text.secondary', mr: 0.5 }}>{frame ? `${frame.frameW}×${frame.frameH}` : '16×16'}</Typography>
          {controls}
          <PreviewButton label={showGrid ? 'Hide grid' : 'Show grid'} onClick={onToggleGrid}>
            <GridOnRoundedIcon sx={{ fontSize: 16, ...(showGrid && { color: '#5d9eff' }) }} />
          </PreviewButton>
        </>
      )}
    >
      {showGrid && (
        <Box
          sx={{
            position: 'absolute', inset: 0, backgroundSize: '24px 24px',
            backgroundImage: 'linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)',
          }}
        />
      )}
      <Box sx={{ position: 'relative', width, height }}>
        <Box sx={{ position: 'absolute', top: 0, left: 0, width: '170%', borderTop: AXIS }} />
        <Box sx={{ position: 'absolute', top: 0, left: 0, height: '170%', borderLeft: AXIS }} />
        <Typography sx={{ position: 'absolute', bottom: '100%', left: 0, pb: 0.5, fontSize: 11, whiteSpace: 'nowrap', color: 'rgba(160,196,245,0.72)' }}>Origin (0,0)</Typography>
        <Box sx={{ position: 'absolute', top: 0, left: 0 }}><SpriteFrameCanvas frame={frame} scale={scale} /></Box>
        <Box
          data-testid="collision-box"
          sx={{ position: 'absolute', border: '2px solid #5d9eff', boxShadow: '0 0 0 1px rgba(10,14,20,0.9)', bgcolor: 'rgba(93,158,255,0.12)' }}
          style={{
            left: collisionBox.offsetX * scale, top: collisionBox.offsetY * scale,
            width: collisionBox.width * scale, height: collisionBox.height * scale,
          }}
        >
          <CollisionBoxHandles box={collisionBox} scale={scale} onChange={onResizeBox} />
        </Box>
      </Box>
    </PreviewArea>
  )
}
