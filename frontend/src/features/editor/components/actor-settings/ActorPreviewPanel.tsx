import GridOnRoundedIcon from '@mui/icons-material/GridOnRounded'
import { Box, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import { type ReactNode, useState } from 'react'
import { editorTokens } from '../../../../app/theme'
import { PreviewArea, PreviewButton } from '../../sprites/components/inspector/PreviewArea'
import { CollisionBoxHandles } from './CollisionBoxHandles'
import type { CollisionArea } from './actorForm'
import { boxColors } from './boxColors'
import { previewArea } from './spriteOptions'
import { SpriteFrameCanvas } from './SpriteFrameCanvas'
import type { SpriteFrameSource } from './types'

const AXIS = '1px dashed rgba(93,158,255,0.35)'

type BoxId = keyof typeof boxColors
const BOX_NAMES: Record<BoxId, string> = { collisionBox: 'Collision box', walkingArea: 'Walking area' }
const TEST_IDS: Record<BoxId, string> = { collisionBox: 'collision-box', walkingArea: 'walking-area' }

type ActorPreviewPanelProps = {
  frame: SpriteFrameSource | null
  /** All frames that are shown here one after the other. By default, only this one. */
  allFrames?: SpriteFrameSource[]
  collisionBox: CollisionArea
  showGrid: boolean
  onToggleGrid: () => void
  onResizeBox: (box: CollisionArea) => void
  /** Only the player has a second box. A switch then decides which one can be resized, because both can share corners. */
  walkingArea?: { box: CollisionArea; onResize: (box: CollisionArea) => void }
  /** More buttons in front of the one for the grid. */
  controls?: ReactNode
}

/** A player or an enemy with its boxes. All are measured from the origin. */
export function ActorPreviewPanel({ frame, allFrames = frame ? [frame] : [], collisionBox, showGrid, onToggleGrid, onResizeBox, walkingArea, controls }: ActorPreviewPanelProps) {
  const { width, height, scale } = previewArea(allFrames)
  const [selected, setSelected] = useState<BoxId>('collisionBox')
  const boxes: Array<{ id: BoxId; box: CollisionArea; onResize: (box: CollisionArea) => void }> = [
    { id: 'collisionBox', box: collisionBox, onResize: onResizeBox },
    ...(walkingArea ? [{ id: 'walkingArea' as const, ...walkingArea }] : []),
  ]
  return (
    <PreviewArea
      height={384}
      controls={(
        <>
          <Typography sx={{ fontSize: 12, lineHeight: '24px', color: 'text.secondary', mr: 0.5 }}>{frame ? `${frame.frameW}×${frame.frameH}` : '16×16'}</Typography>
          {walkingArea && (
            <ToggleButtonGroup
              exclusive size="small" aria-label="Box to resize" value={selected}
              onChange={(_event, id: BoxId | null) => { if (id) setSelected(id) }}
              sx={{ mr: 0.5 }}
            >
              {boxes.map(({ id }) => (
                <ToggleButton
                  key={id} value={id}
                  sx={{
                    height: editorTokens.control.heightCompact, px: 1, gap: 0.75, borderColor: 'rgba(255,255,255,0.10)', color: '#8f9baa', fontSize: 12, textTransform: 'none',
                    '&.Mui-selected': { color: '#4d9cff', bgcolor: 'rgba(77,156,255,0.12)' },
                  }}
                >
                  <Box component="span" sx={{ width: 8, height: 8, borderRadius: '2px', border: `2px solid ${boxColors[id]}` }} />
                  {BOX_NAMES[id]}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          )}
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
        {/* The selected one is in front, so that the other one does not cover its handles. */}
        {boxes.sort((a, b) => Number(a.id === selected) - Number(b.id === selected)).map(({ id, box, onResize }) => (
          <Box
            key={id}
            data-testid={TEST_IDS[id]}
            sx={{ position: 'absolute', border: `2px solid ${boxColors[id]}`, boxShadow: '0 0 0 1px rgba(10,14,20,0.9)', bgcolor: `${boxColors[id]}1f` }}
            style={{ left: box.offsetX * scale, top: box.offsetY * scale, width: box.width * scale, height: box.height * scale }}
          >
            {id === selected && <CollisionBoxHandles box={box} scale={scale} color={boxColors[id]} onChange={onResize} />}
          </Box>
        ))}
      </Box>
    </PreviewArea>
  )
}
