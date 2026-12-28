import { TextField } from '@mui/material'
import { SettingRow } from '../components/actor-settings/SettingFields'
import { InspectorGroup } from '../components/InspectorGroup'
import { canFail, type DialogChoice, MAX_DIALOG_LABEL } from '../model/dialog'
import { setTarget } from './dialogDraft'
import { ExchangeSettings, type ExchangeSettingsProps } from './ExchangeSettings'
import { StepTargetField } from './StepTargetField'

/** The text of an answer, where it leads, and what it checks, takes and gives. */
export function ChoiceSettings(props: ExchangeSettingsProps<DialogChoice>) {
  const { value: choice, nodes, problems, groups, onChange, onCreateTarget } = props
  const textProblem = problems.find(({ field }) => field === 'text')?.message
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
        <StepTargetField
          shortLabel="Leads to" label="Answer leads to" nodes={nodes} value={choice.nextId}
          onChange={(target) => onChange(setTarget(choice, 'nextId', target))} onCreate={() => onCreateTarget('nextId')}
        />
      </InspectorGroup>
      <ExchangeSettings {...props} subject="answer" canFail={canFail(choice)} />
    </>
  )
}
