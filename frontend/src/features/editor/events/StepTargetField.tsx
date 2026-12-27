import { MenuItem } from '@mui/material'
import { SettingRow, SettingSelect } from '../components/actor-settings/SettingFields'
import { type DialogNode, MAX_DIALOG_NODES } from '../model/dialog'
import type { StepTarget } from './dialogDraft'
import { stepTitle } from './stepTitle'

const END = ' end'
const NEW = ' new'

type StepTargetFieldProps = {
  /** In front of the field. */
  shortLabel: string
  label: string
  nodes: DialogNode[]
  value: string | null | undefined
  /** A new step is added, and then this is where it leads. */
  onCreate: () => void
  onChange: (target: StepTarget) => void
}

/** Where a step or an answer leads. */
export function StepTargetField({ shortLabel, label, nodes, value, onCreate, onChange }: StepTargetFieldProps) {
  const isMissing = value != null && !nodes.some(({ id }) => id === value)
  return (
    <SettingRow label={shortLabel}>
      <SettingSelect
        label={label} value={value ?? END} error={isMissing} helperText={isMissing ? 'This step was deleted. Choose another one.' : undefined}
        onChange={(target) => (target === NEW ? onCreate() : onChange(target === END ? null : target))}
      >
        <MenuItem value={END}>End of the dialog</MenuItem>
        {isMissing && <MenuItem value={value}>Missing step</MenuItem>}
        {nodes.map((node, index) => <MenuItem key={node.id} value={node.id}>{stepTitle(node, index)}</MenuItem>)}
        {nodes.length < MAX_DIALOG_NODES && <MenuItem value={NEW}>New step</MenuItem>}
      </SettingSelect>
    </SettingRow>
  )
}
