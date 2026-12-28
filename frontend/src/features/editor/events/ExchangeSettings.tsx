import { Box, Button, MenuItem, Typography } from '@mui/material'
import { hintSx } from '../components/actor-settings/panelStyles'
import { SettingRow, SettingSelect } from '../components/actor-settings/SettingFields'
import type { GroupState } from '../components/actor-settings/useGroups'
import { dialogSecondaryButtonSx } from '../components/dialogButtonStyles'
import { InspectorGroup } from '../components/InspectorGroup'
import type { ProjectItems } from '../components/ItemIdField'
import { allRequests, type DialogChoice, type DialogItem, type DialogNode, type DialogProblem, type DialogRequest, hasChecks, hasConditions, nodeEffects } from '../model/dialog'
import { setCheckpoint, setRequests, setRewards, setTarget } from './dialogDraft'
import { DialogItemList } from './DialogItemList'
import { StepTargetField } from './StepTargetField'
import type { Checkpoints } from './useCheckpoints'

export type DialogGroupId = 'answer' | 'items' | 'failure'

/** What the settings of an answer and of a step without answers have in common. */
export type ExchangeSettingsProps<T extends DialogNode | DialogChoice> = {
  value: T
  /** The step, or the one of the answer. */
  node: DialogNode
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
  value, subject, canFail, node, nodes, problems, projectItems, checkpoints, isOneTime, groups, onChange, onCreateTarget,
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
  // What is already set stays visible, also at a place where it is no longer allowed.
  const effects = nodeEffects(node)
  const showsChecks = !effects.rewards || hasChecks(value)
  const isEnding = value.nextId == null
  const showsRewards = rewards.length > 0 || (isEnding && !effects.checks)
  const isPaying = requests.some(({ action }) => action === 'handover')
  const isPaidBefore = isPaying && rewards.length === 0 && !!nodes.find(({ id }) => id === value.nextId)?.rewards?.length
  const isCheckpointMissing = hasNoOption && checkpoints.isComplete

  return (
    <>
      <InspectorGroup title="Conditions and rewards" summary={hasConditions(value) || rewards.length > 0 ? 'Set' : 'None'} problem={itemProblems.length > 0 ? 'correction' : null} {...groups('items')}>
        {showsChecks && (
          <>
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
          </>
        )}
        <DialogItemList label="Player gives" {...requested('handover')} />
        {showsRewards && <DialogItemList label="Player receives" items={rewards} projectItems={projectItems} onChange={(next) => onChange(setRewards(value, next))} />}
        {!showsChecks && <Typography sx={hintSx}>This step gives a reward, so it cannot check anything. Use an earlier step for the check.</Typography>}
        {!showsRewards && (
          <Typography sx={hintSx}>
            {effects.checks ? 'This step checks something, so it cannot give a reward. Let the check lead to a last step that gives it.' : `Only the end of a dialog can give a reward. This ${subject} leads to another step.`}
          </Typography>
        )}
        {isPaidBefore && <Typography sx={hintSx}>The player pays here even if the reward of the next step does not fit. To exchange both at once, let one {subject} take and give, and end the dialog.</Typography>}
        {itemProblems.map(({ message }) => <Typography key={message} role="alert" sx={{ ...hintSx, color: 'error.main' }}>{message}</Typography>)}
        {!isOneTime && rewards.length > 0 && !isPaying && <Typography sx={hintSx}>Given each time the message runs. “Only once” changes that.</Typography>}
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
