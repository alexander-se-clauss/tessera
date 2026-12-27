import { Box, Button, MenuItem, TextField, Typography } from '@mui/material'
import { hintSx } from '../components/actor-settings/panelStyles'
import { SettingRow, SettingSelect, WholeNumberField } from '../components/actor-settings/SettingFields'
import { ItemIcon } from '../components/configure-player/ItemIcon'
import { dialogSecondaryButtonSx } from '../components/dialogButtonStyles'
import { InspectorGroup } from '../components/InspectorGroup'
import type { ProjectItems } from '../components/ItemIdField'
import type { GroupState } from '../components/actor-settings/useGroups'
import { canFail, type DialogChoice, type DialogNode, type DialogProblem, MAX_DIALOG_LABEL, MAX_RUPEES } from '../model/dialog'
import { setChoiceTarget, setCost, setRequirement } from './dialogDraft'
import { StepTargetField } from './StepTargetField'
import type { Checkpoints } from './useCheckpoints'

export type ChoiceGroupId = 'answer' | 'requirements' | 'failure'

type ChoiceSettingsProps = {
  choice: DialogChoice
  nodes: DialogNode[]
  /** Of this answer. */
  problems: DialogProblem[]
  projectItems: ProjectItems
  checkpoints: Checkpoints
  groups: GroupState<ChoiceGroupId>
  onChange: (choice: DialogChoice) => void
  /** Adds a step and makes it the target. */
  onCreateTarget: (field: 'nextId' | 'failureId') => void
}

/** The text of an answer, where it leads, and what it needs. */
export function ChoiceSettings({ choice, nodes, problems, projectItems: { items, sprites }, checkpoints, groups, onChange, onCreateTarget }: ChoiceSettingsProps) {
  const { requires } = choice
  const textProblem = problems.find(({ field }) => field === 'text')?.message
  const target = (field: 'nextId' | 'failureId') => ({
    nodes, value: choice[field],
    onChange: (next: string | null) => onChange(setChoiceTarget(choice, field, next)),
    onCreate: () => onCreateTarget(field),
  })
  const itemId = requires?.itemId ?? ''
  const isItemMissing = itemId !== '' && !items.some(({ id }) => id === itemId)
  const checkpointId = requires?.checkpointId ?? ''
  const hasNoOption = checkpointId !== '' && !checkpoints.options.some(({ id }) => id === checkpointId)
  const isCheckpointMissing = hasNoOption && checkpoints.isComplete

  return (
    <>
      <InspectorGroup title="Answer" {...groups('answer')}>
        <SettingRow label="Text">
          <TextField
            value={choice.label} fullWidth error={!!textProblem} helperText={textProblem}
            onChange={({ target }) => onChange({ ...choice, label: target.value })}
            slotProps={{ htmlInput: { maxLength: MAX_DIALOG_LABEL, 'aria-label': 'Answer text' } }}
          />
        </SettingRow>
        <StepTargetField shortLabel="Leads to" label="Answer leads to" {...target('nextId')} />
      </InspectorGroup>

      <InspectorGroup title="Requirements" summary={canFail(choice) ? 'Set' : 'None'} {...groups('requirements')}>
        <SettingRow label="Item">
          <SettingSelect
            label="Required item" value={itemId} error={isItemMissing}
            helperText={isItemMissing ? 'This item does not exist in the project, so the answer always fails.' : items.length === 0 ? 'Create items in Player → Configure player….' : undefined}
            onChange={(value) => onChange(setRequirement(choice, { itemId: value }))}
          >
            <MenuItem value="">None</MenuItem>
            {isItemMissing && <MenuItem value={itemId}>{`Missing: ${itemId}`}</MenuItem>}
            {items.map((item) => (
              <MenuItem key={item.id} value={item.id}>
                <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                  <ItemIcon item={item} sprites={sprites} size={20} />
                  <Box component="span" sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.name}</Box>
                </Box>
              </MenuItem>
            ))}
          </SettingSelect>
        </SettingRow>
        <SettingRow label="Checkpoint">
          <SettingSelect
            label="Required checkpoint" value={checkpointId} error={isCheckpointMissing}
            helperText={isCheckpointMissing ? 'This checkpoint was deleted, so the answer always fails.' : undefined}
            onChange={(value) => onChange(setRequirement(choice, { checkpointId: value ? Number(value) : null }))}
          >
            <MenuItem value="">None</MenuItem>
            {hasNoOption && <MenuItem value={checkpointId}>{checkpoints.isComplete ? 'Missing checkpoint' : 'Loading…'}</MenuItem>}
            {checkpoints.options.map(({ id, label }) => <MenuItem key={id} value={id}>{label}</MenuItem>)}
          </SettingSelect>
        </SettingRow>
        {checkpoints.hasFailed && (
          <Box role="alert">
            <Typography sx={{ ...hintSx, color: 'error.main', mb: 1 }}>The checkpoints of some maps could not be loaded.</Typography>
            <Button onClick={checkpoints.retry} sx={dialogSecondaryButtonSx}>Try again</Button>
          </Box>
        )}
        <SettingRow label="Rupees">
          <WholeNumberField label="Minimum of rupees" shortLabel="At least" value={requires?.minRupees ?? 0} min={0} max={MAX_RUPEES} onChange={(minRupees) => onChange(setRequirement(choice, { minRupees }))} />
        </SettingRow>
        <SettingRow label="Price">
          <WholeNumberField label="Price in rupees" shortLabel="Pays" value={choice.cost ?? 0} min={0} max={MAX_RUPEES} onChange={(cost) => onChange(setCost(choice, cost))} />
        </SettingRow>
        <Typography sx={{ ...hintSx, fontSize: 12 }}>Only the price is taken. The player keeps the item.</Typography>
      </InspectorGroup>

      {canFail(choice) && (
        <InspectorGroup title="If a requirement is not met" {...groups('failure')}>
          <StepTargetField shortLabel="Leads to" label="Failed answer leads to" {...target('failureId')} />
        </InspectorGroup>
      )}
    </>
  )
}
