import { Typography } from '@mui/material'
import { hintSx } from '../components/actor-settings/panelStyles'
import type { GroupState } from '../components/actor-settings/useGroups'
import { InspectorGroup } from '../components/InspectorGroup'
import type { ProjectItems } from '../components/ItemIdField'
import type { DialogNode, DialogProblem } from '../model/dialog'
import type { ChoiceGroupId } from './ChoiceSettings'
import { setRewards } from './dialogDraft'
import { REPEATED_GIFT } from './dialogHints'
import { DialogItemList } from './DialogItemList'

type StepSettingsProps = {
  /** A step without answers. */
  node: DialogNode
  /** Of this step. */
  problems: DialogProblem[]
  projectItems: ProjectItems
  /** Whether the message runs only once. */
  isOneTime: boolean
  groups: GroupState<ChoiceGroupId>
  onChange: (node: DialogNode) => void
}

/** What the player receives when the step opens. */
export function StepSettings({ node, problems, projectItems, isOneTime, groups, onChange }: StepSettingsProps) {
  const rewards = node.rewards ?? []
  const problem = problems.find(({ field }) => field === 'items')?.message
  return (
    <InspectorGroup title="Conditions and rewards" summary={rewards.length > 0 ? 'Set' : 'None'} problem={problem ? 'correction' : null} {...groups('items')}>
      <DialogItemList label="Player receives" items={rewards} projectItems={projectItems} onChange={(next) => onChange(setRewards(node, next))} />
      {problem && <Typography role="alert" sx={{ ...hintSx, color: 'error.main' }}>{problem}</Typography>}
      {!isOneTime && rewards.length > 0 && <Typography sx={hintSx}>{REPEATED_GIFT}</Typography>}
    </InspectorGroup>
  )
}
