import { Box, Button, MenuItem, TextField, Typography } from '@mui/material'
import { hintSx } from '../components/actor-settings/panelStyles'
import { SettingRow, SettingSelect } from '../components/actor-settings/SettingFields'
import { dialogSecondaryButtonSx } from '../components/dialogButtonStyles'
import { InspectorGroup } from '../components/InspectorGroup'
import type { ProjectItems } from '../components/ItemIdField'
import type { GroupState } from '../components/actor-settings/useGroups'
import { allRequests, canFail, type DialogChoice, type DialogItem, type DialogNode, type DialogProblem, type DialogRequest, MAX_DIALOG_LABEL } from '../model/dialog'
import { setCheckpoint, setChoiceTarget, setRequests, setRewards } from './dialogDraft'
import { REPEATED_GIFT } from './dialogHints'
import { DialogItemList } from './DialogItemList'
import { StepTargetField } from './StepTargetField'
import type { Checkpoints } from './useCheckpoints'

export type ChoiceGroupId = 'answer' | 'items' | 'failure'

type ChoiceSettingsProps = {
  choice: DialogChoice
  nodes: DialogNode[]
  /** Of this answer. */
  problems: DialogProblem[]
  projectItems: ProjectItems
  checkpoints: Checkpoints
  /** Whether the message runs only once. */
  isOneTime: boolean
  groups: GroupState<ChoiceGroupId>
  onChange: (choice: DialogChoice) => void
  /** Adds a step and makes it the target. */
  onCreateTarget: (field: 'nextId' | 'failureId') => void
}

/** The text of an answer, where it leads, and what it checks, takes and gives. */
export function ChoiceSettings({ choice, nodes, problems, projectItems, checkpoints, isOneTime, groups, onChange, onCreateTarget }: ChoiceSettingsProps) {
  const requests = allRequests(choice)
  const rewards = choice.rewards ?? []
  const requested = (action: DialogRequest['action']) => ({
    items: requests.filter((request) => request.action === action).map(({ itemType, itemId, amount }) => ({ itemType, itemId, amount })),
    isRequest: true, projectItems,
    onChange: (next: DialogItem[]) => onChange(setRequests(choice, action, next)),
  })
  const itemProblems = problems.filter(({ field }) => field === 'items' || field === 'rupees')
  const textProblem = problems.find(({ field }) => field === 'text')?.message
  const target = (field: 'nextId' | 'failureId') => ({
    nodes, value: choice[field],
    onChange: (next: string | null) => onChange(setChoiceTarget(choice, field, next)),
    onCreate: () => onCreateTarget(field),
  })
  const checkpointId = choice.requires?.checkpointId ?? ''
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

      <InspectorGroup title="Conditions and rewards" summary={canFail(choice) ? 'Set' : 'None'} problem={itemProblems.length > 0 ? 'correction' : null} {...groups('items')}>
        <DialogItemList label="Player must have" {...requested('check')} />
        <SettingRow label="Checkpoint">
          <SettingSelect
            label="Required checkpoint" value={checkpointId} error={isCheckpointMissing}
            helperText={isCheckpointMissing ? 'This checkpoint was deleted, so the answer always fails.' : undefined}
            onChange={(value) => onChange(setCheckpoint(choice, value ? Number(value) : null))}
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
        <DialogItemList label="Player gives" {...requested('handover')} />
        <DialogItemList label="Player receives" items={rewards} projectItems={projectItems} onChange={(next) => onChange(setRewards(choice, next))} />
        {itemProblems.map(({ message }) => <Typography key={message} role="alert" sx={{ ...hintSx, color: 'error.main' }}>{message}</Typography>)}
        {!isOneTime && rewards.length > 0 && !requests.some(({ action }) => action === 'handover') && <Typography sx={hintSx}>{REPEATED_GIFT}</Typography>}
      </InspectorGroup>

      {canFail(choice) && (
        <InspectorGroup title="If the answer fails" {...groups('failure')}>
          <StepTargetField shortLabel="Leads to" label="Failed answer leads to" {...target('failureId')} />
          {isOneTime && <Typography sx={hintSx}>“Only once” also uses up the message if the answer fails.</Typography>}
        </InspectorGroup>
      )}
    </>
  )
}
