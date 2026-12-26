import EditIcon from '@mui/icons-material/Edit'
import { Box, Button, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import type { Rect, ResolvedActionStep } from '../../model/itemActions'
import type { Facing } from '../../model/spriteActions'
import type { CollisionBox } from '../../model/types'
import { ActionGuide } from '../../sprites/components/action/ActionGuide'
import { ActionTimeline } from '../../sprites/components/action/ActionTimeline'
import { DirectionPicker } from '../../sprites/components/DirectionPicker'
import { dialogSecondaryButtonSx } from '../dialogButtonStyles'
import { AreaOutline } from './AreaOutline'
import { hintSx, previewColumnSx } from './panelStyles'
import { type SideStatus, sideStatus } from './sideStatus'
import type { ActionPreviewState } from './useActionPreview'

const MOVEMENT_COLOR = '#5d9eff'
const CONTACT_COLOR = '#ffb454'

export type PreviewMessage = {
  text: string
  isWarning: boolean
  /** Whether the sprite has to be changed, so that a button leads there. */
  isSpriteToBlame: boolean
}

type ActionPreviewPanelProps = {
  preview: ActionPreviewState
  collisionBox: CollisionBox
  message: PreviewMessage | null
  onEditSprite: () => void
  /** Makes the contact area movable and resizable. */
  onChangeArea?: (area: Rect) => void
  /** What the directions have. Without it, those of the shown action. */
  statusOf?: (side: Facing) => SideStatus
  /** Shown instead of the selected step while more than this action is played. */
  playedStep?: ResolvedActionStep | null
  /** Shown above the steps. */
  children?: ReactNode
}

/** Shows one direction of an action, with the box of the movement and the area that hits. */
export function ActionPreviewPanel({ preview, collisionBox, message, onEditSprite, onChangeArea, statusOf, playedStep, children }: ActionPreviewPanelProps) {
  const { facing, usedAction, steps } = preview
  const step = playedStep === undefined ? preview.step : playedStep

  return (
    <Box sx={previewColumnSx}>
      <DirectionPicker selected={facing} onSelect={preview.showFacing} status={statusOf ?? ((side) => sideStatus(usedAction, side))} />
      <ActionGuide
        {...preview.scene}
        step={step}
        height={256}
        renderOverlay={(zoom) => (
          <>
            <AreaOutline
              label="Movement box" color={MOVEMENT_COLOR} zoom={zoom}
              area={{ x: collisionBox.offsetX ?? 0, y: collisionBox.offsetY ?? 0, width: collisionBox.width, height: collisionBox.height }}
            />
            {step?.contactArea && <AreaOutline label="Contact area" color={CONTACT_COLOR} isDashed zoom={zoom} area={step.contactArea} onChange={onChangeArea} />}
          </>
        )}
      />
      <Box sx={{ display: 'flex', gap: 1.5 }}>
        <LegendEntry color={MOVEMENT_COLOR}>Movement</LegendEntry>
        <LegendEntry color={CONTACT_COLOR} isDashed>Contact</LegendEntry>
      </Box>
      {message && (
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
          <Typography role="status" sx={{ ...hintSx, flex: 1, minWidth: 200, ...(message.isWarning && { color: 'warning.main' }) }}>{message.text}</Typography>
          {message.isSpriteToBlame && <Button startIcon={<EditIcon sx={{ fontSize: 16 }} />} onClick={onEditSprite} sx={dialogSecondaryButtonSx}>Edit sprite</Button>}
        </Box>
      )}
      {children}
      {steps.length > 0 && (
        <ActionTimeline {...preview.scene} steps={steps} shownIndex={preview.shownIndex} isPlaying={preview.isPlaying} onTogglePlay={preview.togglePlay} onSelect={preview.showStep} />
      )}
    </Box>
  )
}

function LegendEntry({ color, isDashed, children }: { color: string; isDashed?: boolean; children: ReactNode }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, fontSize: 12, lineHeight: '16px', color: 'text.secondary' }}>
      <Box aria-hidden sx={{ width: 14, height: 10, border: `2px ${isDashed ? 'dashed' : 'solid'} ${color}`, borderRadius: '2px' }} />
      {children}
    </Box>
  )
}
