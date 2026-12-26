import AddIcon from '@mui/icons-material/Add'
import DeleteIcon from '@mui/icons-material/Delete'
import { Box, Button, IconButton, Tooltip, Typography } from '@mui/material'
import type { ActionSet, Rect } from '../../model/itemActions'
import { mirroredContactAreas, moveContactArea } from '../../model/itemLinks'
import { facingLabel } from '../../sprites/model/actionDraft'
import { dialogSecondaryButtonSx } from '../dialogButtonStyles'
import { InspectorGroup } from '../InspectorGroup'
import { defaultContactArea, EQUIPMENT_LIMITS, setContactArea } from './itemDraft'
import { LostContactAreas } from './LostContactAreas'
import { hintSx } from '../actor-settings/panelStyles'
import { SettingRow, WholeNumberField } from '../actor-settings/SettingFields'
import type { ItemPreviewState } from './useItemPreview'
import type { PlayerGroups } from './playerDraft'

const { pixels } = EQUIPMENT_LIMITS

type ContactAreaControlsProps = {
  preview: ItemPreviewState
  groups: PlayerGroups
  onChangeSet: (change: (actionSet: ActionSet) => ActionSet) => void
  /** Null removes the area. Missing on a side that only mirrors the other one. */
  onChangeArea?: (area: Rect | null) => void
}

/** The area that the shown step hits, relative to the upper left corner of the base frame. */
export function ContactAreaControls({ preview, groups, onChangeSet, onChangeArea }: ContactAreaControlsProps) {
  const { actionSet, usedAction, facing, baseFrame, step, shownIndex, lostSteps, mirroredSide } = preview
  if (!actionSet || (!step && lostSteps.length === 0)) return null
  const area = step?.contactArea ?? null
  const copiedAreas = onChangeArea && usedAction ? mirroredContactAreas(actionSet, usedAction, facing, baseFrame) : null
  const renderField = (field: keyof Rect, label: string, shortLabel: string, min: number) => area && onChangeArea && (
    <WholeNumberField label={label} shortLabel={shortLabel} value={area[field]} min={min} max={pixels} onChange={(value) => onChangeArea({ ...area, [field]: value })} />
  )

  return (
    <InspectorGroup
      title={step ? `Contact area of step ${shownIndex + 1}` : 'Contact areas'}
      summary={area ? `${area.width} × ${area.height} px` : 'None'}
      problem={lostSteps.length > 0 ? 'repair' : null}
      actions={area && onChangeArea && (
        <Tooltip title="Remove area">
          <IconButton size="small" aria-label="Remove area" onClick={() => onChangeArea(null)} sx={{ width: 28, height: 28, color: '#8b949e', '&:hover': { color: 'error.light' } }}>
            <DeleteIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Tooltip>
      )}
      {...groups('contact')}
    >
      {/* The fields keep what is typed, so each step needs its own ones. */}
      {step && onChangeArea && (area ? (
        <Box key={step.id} sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          <SettingRow label="Position" columns="1fr 1fr">
            {renderField('x', 'X (px)', 'X', -pixels)}
            {renderField('y', 'Y (px)', 'Y', -pixels)}
          </SettingRow>
          <SettingRow label="Size" columns="1fr 1fr">
            {renderField('width', 'Width (px)', 'W', 1)}
            {renderField('height', 'Height (px)', 'H', 1)}
          </SettingRow>
          <Typography sx={{ ...hintSx, fontSize: 12 }}>Drag the area in the preview, or use the arrow keys on it. Shift and the arrow keys change the size.</Typography>
        </Box>
      ) : (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <Typography sx={hintSx}>This step hits nothing.</Typography>
          <Button aria-label="Add contact area" startIcon={<AddIcon sx={{ fontSize: 16 }} />} onClick={() => onChangeArea(defaultContactArea(facing, baseFrame))} sx={dialogSecondaryButtonSx}>Add area</Button>
        </Box>
      ))}
      {copiedAreas && (
        <Button
          onClick={() => onChangeSet((current) => ({ ...current, behavior: { ...current.behavior, contactAreas: { ...current.behavior.contactAreas, ...copiedAreas } } }))}
          sx={{ ...dialogSecondaryButtonSx, alignSelf: 'flex-start' }}
        >
          {`Copy the contact areas of ${facing === 'left' ? 'right' : 'left'}, mirrored`}
        </Button>
      )}
      {mirroredSide && (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <Typography sx={hintSx}>{`${facingLabel(facing)} mirrors ${mirroredSide}, also its contact areas.`}</Typography>
          <Button onClick={() => preview.showFacing(mirroredSide)} sx={{ ...dialogSecondaryButtonSx, flexShrink: 0 }}>{`Edit ${mirroredSide}`}</Button>
        </Box>
      )}
      {lostSteps.length > 0 && (
        <LostContactAreas
          areas={lostSteps.map((stepId) => ({ stepId, area: actionSet.behavior.contactAreas[stepId] }))}
          stepNumber={step && onChangeArea && !area ? shownIndex + 1 : null}
          onMove={(stepId) => { if (step) onChangeSet((current) => moveContactArea(current, stepId, step.id)) }}
          onRemove={(stepIds) => onChangeSet((current) => stepIds.reduce((set, stepId) => setContactArea(set, stepId, null), current))}
        />
      )}
    </InspectorGroup>
  )
}
