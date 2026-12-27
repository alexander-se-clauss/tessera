import { Box, Button, MenuItem, Typography } from '@mui/material'
import { hintSx } from '../components/actor-settings/panelStyles'
import { SettingRow, SettingSelect } from '../components/actor-settings/SettingFields'
import type { GroupState } from '../components/actor-settings/useGroups'
import { dialogSecondaryButtonSx } from '../components/dialogButtonStyles'
import { InspectorGroup } from '../components/InspectorGroup'
import type { ProjectItems } from '../components/ItemIdField'
import { allRequests, type DialogChoice, type DialogItem, type DialogNode, type DialogProblem, type DialogRequest, hasConditions } from '../model/dialog'
import { setCheckpoint, setRequests, setRewards, setTarget } from './dialogDraft'
import { DialogItemList } from './DialogItemList'
import { StepTargetField } from './StepTargetField'
import type { Checkpoints } from './useCheckpoints'

export type DialogGroupId = 'answer' | 'items' | 'failure'

/** What the settings of an answer and of a step without answers have in common. */
export type ExchangeSettingsProps<T extends DialogNode | DialogChoice> = {
  value: T
  nodes: DialogNode[]
  /** Of this answer or step. */
  problems: DialogProblem[]
  projectItems: ProjectItems
  checkpoints: Checkpoints
  /** Whether the message runs only once. */
  isOneTime: boolean
  groups: GroupState<DialogGroupId>
  onChange: (value: T) => void
  /** Adds a step and makes it the target. */
  onCreateTarget: (field: 'nextId' | 'failureId') => void
}

type OwnerProps = {
  /** "answer" or "step". */
  subject: string
  /** Whether it can go on with the failure target. */
  canFail: boolean
}

/** What is checked, taken and given, and where the dialog goes on if that is not possible. */
export function ExchangeSettings<T extends DialogNode | DialogChoice>({
  value, subject, canFail, nodes, problems, projectItems, checkpoints, isOneTime, groups, onChange, onCreateTarget,
}: ExchangeSettingsProps<T> & OwnerProps) {
  const requests = allRequests(value)
  const rewards = value.rewards ?? []
  const requested = (action: DialogRequest['action']) => ({
    items: requests.filter((request) => request.action === action).map(({ itemType, itemId, amount }) => ({ itemType, itemId, amount })),
    isRequest: true, projectItems,
    onChange: (next: DialogItem[]) => onChange(setRequests(value, action, next)),
  })
  const itemProblems = problems.filter(({ field }) => field === 'items' || field === 'rupees')
  const checkpointId = value.requires?.checkpointId ?? ''
  const hasNoOption = checkpointId !== '' && !checkpoints.options.some(({ id }) => id === checkpointId)
  const isCheckpointMissing = hasNoOption && checkpoints.isComplete

  return (
    <>
      <InspectorGroup title="Conditions and rewards" summary={hasConditions(value) || rewards.length > 0 ? 'Set' : 'None'} problem={itemProblems.length > 0 ? 'correction' : null} {...groups('items')}>
        <DialogItemList label="Player must have" {...requested('check')} />
        <SettingRow label="Checkpoint">
          <SettingSelect
            label="Required checkpoint" value={checkpointId} error={isCheckpointMissing}
            helperText={isCheckpointMissing ? 'This checkpoint was deleted, so this always fails.' : undefined}
            onChange={(id) => onChange(setCheckpoint(value, id ? Number(id) : null))}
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
        <DialogItemList label="Player receives" items={rewards} projectItems={projectItems} onChange={(next) => onChange(setRewards(value, next))} />
        {itemProblems.map(({ message }) => <Typography key={message} role="alert" sx={{ ...hintSx, color: 'error.main' }}>{message}</Typography>)}
        {!isOneTime && rewards.length > 0 && !requests.some(({ action }) => action === 'handover') && <Typography sx={hintSx}>Given each time the message runs. “Only once” changes that.</Typography>}
      </InspectorGroup>

      {(canFail || problems.some(({ field }) => field === 'failureId')) && (
        <InspectorGroup title={`If the ${subject} fails`} {...groups('failure')}>
          <StepTargetField
            shortLabel="Leads to" label={`Failed ${subject} leads to`} nodes={nodes} value={value.failureId}
            onChange={(target) => onChange(setTarget(value, 'failureId', target))} onCreate={() => onCreateTarget('failureId')}
          />
          {isOneTime && <Typography sx={hintSx}>“Only once” also uses up the message if the {subject} fails.</Typography>}
        </InspectorGroup>
      )}
    </>
  )
}
