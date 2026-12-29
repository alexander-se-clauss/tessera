import { TextField } from '@mui/material'
import { SettingRow } from '../components/actor-settings/SettingFields'
import { InspectorGroup } from '../components/InspectorGroup'
import { canFail, type DialogChoice, MAX_DIALOG_LABEL } from '../model/dialog'
import type { StoryPhase } from '../model/story'
import { storySource, storySourceProblem } from '../model/storyEvent'
import { AnswerStoryField } from './AdvanceStoryFields'
import { setStorySource, setTarget } from './dialogDraft'
import { ExchangeSettings, type ExchangeSettingsProps } from './ExchangeSettings'
import { StepTargetField } from './StepTargetField'

/** The text of an answer, where it leads, and what it checks, takes and gives. */
export function ChoiceSettings({ storyPhases, ...props }: ExchangeSettingsProps<DialogChoice> & { storyPhases: StoryPhase[] }) {
  const { value: choice, nodes, problems, groups, onChange, onCreateTarget } = props
  const textProblem = problems.find(({ field }) => field === 'text')?.message
  const source = storySource(choice)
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
      {(storyPhases.length > 0 || source) && (
        <InspectorGroup title="Story" summary={source ? 'Advances' : 'None'} problem={source && storySourceProblem(choice, storyPhases) ? 'correction' : null} {...groups('story')}>
          <AnswerStoryField properties={choice} storyPhases={storyPhases} onChange={(fromPhase) => onChange(setStorySource(choice, fromPhase))} />
        </InspectorGroup>
      )}
    </>
  )
}
