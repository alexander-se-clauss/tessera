import EditIcon from '@mui/icons-material/Edit'
import { Box, Button, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import type { Rect } from '../../model/itemActions'
import type { Facing } from '../../model/spriteActions'
import type { CollisionBox } from '../../model/types'
import { ActionGuide } from '../../sprites/components/action/ActionGuide'
import { ActionTimeline } from '../../sprites/components/action/ActionTimeline'
import { DirectionPicker } from '../../sprites/components/DirectionPicker'
import { facingLabel, linkedSide } from '../../sprites/model/actionDraft'
import { dialogSecondaryButtonSx } from '../dialogButtonStyles'
import { AreaOutline } from './AreaOutline'
import { itemProblemText } from './itemProblemText'
import { hintSx, previewColumnSx } from '../actor-settings/panelStyles'
import type { SpriteOption } from '../actor-settings/types'
import type { ItemPreviewState } from './useItemPreview'

const MOVEMENT_COLOR = '#5d9eff'
const CONTACT_COLOR = '#ffb454'

type ActionPreviewPanelProps = {
  preview: ItemPreviewState
  sprite: SpriteOption
  collisionBox: CollisionBox
  /** Shown instead of a problem while there is no item. */
  emptyText: string
  onEditSprite: () => void
  /** Makes the contact area movable and resizable. */
  onChangeArea?: (area: Rect) => void
  /** Whether the inspector says what to do about areas without a step. */
  hidesLostAreas?: boolean
}

/** Shows what an item does: one direction of its animation, with the box of the movement and the area that hits. */
export function ActionPreviewPanel({ preview, sprite, collisionBox, emptyText, onEditSprite, onChangeArea, hidesLostAreas = false }: ActionPreviewPanelProps) {
  const { item, facing, usedAction, steps, step } = preview
  const problem = preview.problem === 'lost_contact_areas' && hidesLostAreas ? null : preview.problem
  const message = item ? problem && itemProblemText(problem, sprite.name, facingLabel(facing)) : emptyText
  const isSpriteToBlame = problem === 'missing_sequence' || problem === 'broken_mirror' || problem === 'missing_held_art'
    || (problem !== null && problem !== 'missing_action_set' && sprite.sprite.actions.length === 0)

  /** A side without steps can still be chosen, to see what is missing. */
  const statusOf = (side: Facing) => {
    const sequence = usedAction?.sequences[side]
    const link = usedAction && linkedSide(usedAction, side)
    if (!sequence) return 'empty'
    if (!link) return 'ready'
    const source = usedAction.sequences[link]
    return source && 'steps' in source ? 'linked' : 'invalid'
  }

  return (
    <Box sx={previewColumnSx}>
      <DirectionPicker selected={facing} onSelect={preview.showFacing} status={statusOf} />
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
          <Typography role="status" sx={{ ...hintSx, flex: 1, minWidth: 200, ...(problem && problem !== 'missing_action_set' && { color: 'warning.main' }) }}>{message}</Typography>
          {isSpriteToBlame && <Button startIcon={<EditIcon sx={{ fontSize: 16 }} />} onClick={onEditSprite} sx={dialogSecondaryButtonSx}>Edit sprite</Button>}
        </Box>
      )}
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
