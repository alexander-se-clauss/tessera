import { Box, Button, MenuItem, TextField, Typography } from '@mui/material'
import { useState } from 'react'
import type { Item } from '../../model/equipment'
import { sectionLabelSx } from '../../sprites/components/action/actionStyles'
import { dialogSecondaryButtonSx } from '../dialogButtonStyles'
import { RequiredTextField, WholeNumberField } from './DraftFields'
import { addActionSet, changeActionSet, changeBehavior, changeItem, duplicateActionSet, EQUIPMENT_LIMITS, removeActionSet } from './itemDraft'
import { bindAction, fieldId, type PlayerDraft } from './playerDraft'
import type { SpriteOption } from './types'

type ActionSettingsProps = {
  item: Item
  draft: PlayerDraft
  sprite: SpriteOption
  /** The animation has to be chosen again before saving. */
  isAnimationInvalid: boolean
  onChange: (change: (draft: PlayerDraft) => PlayerDraft) => void
}

/** What the item does. Several items can share an action. */
export function ActionSettings({ item, draft, sprite, isAnimationInvalid, onChange }: ActionSettingsProps) {
  const [isConfirmingRemoval, setIsConfirmingRemoval] = useState(false)
  const { items, actionSets } = draft.equipment
  const { actions } = sprite.sprite
  const actionSet = actionSets.find(({ id }) => id === item.actionSetId)
  const sharing = actionSet ? items.filter(({ id, actionSetId }) => id !== item.id && actionSetId === actionSet.id) : []
  const boundId = draft.loadout.actionBindings.find(({ actionSetId }) => actionSetId === actionSet?.id)?.spriteActionId ?? ''
  const isLost = boundId !== '' && !actions.some(({ id }) => id === boundId)

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Typography sx={sectionLabelSx}>Action</Typography>
      <TextField
        select size="small" label="Action of the item" value={actionSet?.id ?? ''}
        onChange={({ target }) => onChange((current) => changeItem(current, item.id, { actionSetId: target.value || null }))}
        helperText={sharing.length > 0 ? `Shared with ${sharing.map(({ name }) => name).join(', ')}. Changes apply to all of them.` : undefined}
        slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
      >
        <MenuItem value="">None</MenuItem>
        {actionSets.map(({ id, name }) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
      </TextField>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
        <Button onClick={() => onChange((current) => addActionSet(current, item.id))} sx={dialogSecondaryButtonSx}>New action</Button>
        {actionSet && <Button onClick={() => onChange((current) => duplicateActionSet(current, item.id))} sx={dialogSecondaryButtonSx}>Use a copy</Button>}
      </Box>

      {actionSet && (
        <>
          <RequiredTextField
            label="Action name" value={actionSet.name} maxLength={EQUIPMENT_LIMITS.name}
            onChange={(name) => onChange((current) => changeActionSet(current, actionSet.id, (set) => ({ ...set, name })))}
          />
          <TextField
            select size="small" label={`Animation of ${sprite.name}`} value={boundId} error={isAnimationInvalid}
            onChange={({ target }) => onChange((current) => ({ ...current, loadout: bindAction(current.loadout, actionSet.id, target.value || null) }))}
            helperText={isAnimationInvalid
              ? 'Choose an animation of this sprite, or none.'
              : actions.length === 0 ? `${sprite.name} has no actions. Add one with “Edit sprite”.` : undefined}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true, SelectDisplayProps: { id: fieldId('animation') } } }}
          >
            <MenuItem value="">None</MenuItem>
            {actions.map(({ id, name }) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
            {isLost && <MenuItem value={boundId} disabled>Missing animation</MenuItem>}
          </TextField>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr)', gap: 1, alignItems: 'start' }}>
            <RequiredTextField
              label="Contact tag" value={actionSet.behavior.contactTag} maxLength={EQUIPMENT_LIMITS.name} helperText="Objects react to this tag."
              onChange={(contactTag) => onChange((current) => changeActionSet(current, actionSet.id, (set) => changeBehavior(set, { contactTag })))}
            />
            <WholeNumberField
              label="Damage" value={actionSet.behavior.damage} min={0} max={EQUIPMENT_LIMITS.damage}
              onChange={(damage) => onChange((current) => changeActionSet(current, actionSet.id, (set) => changeBehavior(set, { damage })))}
            />
          </Box>
          <Button
            color="error" sx={{ alignSelf: 'flex-start' }}
            onClick={() => {
              if (sharing.length > 0 && !isConfirmingRemoval) setIsConfirmingRemoval(true)
              else onChange((current) => removeActionSet(current, actionSet.id))
            }}
          >
            {isConfirmingRemoval && sharing.length > 0 ? `Delete for ${sharing.length + 1} items?` : 'Delete action'}
          </Button>
        </>
      )}
    </Box>
  )
}
