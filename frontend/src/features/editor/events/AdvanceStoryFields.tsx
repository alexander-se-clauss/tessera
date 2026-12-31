import { PlacementHelp } from '../components/PlacementHelp'
import { MenuItem, TextField } from '@mui/material'
import { SettingRow, SettingSelect } from '../components/actor-settings/SettingFields'
import { phaseAfter, type StoryPhase } from '../model/story'
import { storySource, storySourceOptions, storySourceProblem } from '../model/storyEvent'

type StorySourceProps = {
  /** Of the event or the answer. */
  properties: Record<string, unknown>
  storyPhases: StoryPhase[]
}

/** From which phase an event advances the story. The next phase follows from the order of the story. */
export function AdvanceStoryFields({ properties, storyPhases, onChange }: StorySourceProps & { onChange: (fromPhase: string) => void }) {
  const problem = storySourceProblem(properties, storyPhases)
  return (
    <PlacementHelp label="advancing the story" detail={problem ? undefined : `Goes on to “${nextName(properties, storyPhases)}”. Does nothing in any other phase.`}>
      <TextField
        select label="From phase" fullWidth value={storySource(properties) ?? ''} error={problem !== null}
        helperText={problem}
        onChange={({ target }) => onChange(target.value)}
      >
        {sourceItems({ properties, storyPhases })}
      </TextField>
    </PlacementHelp>
  )
}

/** The same for an answer, which usually does not advance the story. */
export function AnswerStoryField({ properties, storyPhases, onChange }: StorySourceProps & { onChange: (fromPhase: string | null) => void }) {
  const source = storySource(properties)
  const problem = source && storySourceProblem(properties, storyPhases)
  return (
    <SettingRow label="From">
      <SettingSelect
        label="Advance the story from phase" value={source ?? ''} error={!!problem}
        helperText={source ? problem ?? `Goes on to “${nextName(properties, storyPhases)}” when the dialog ends. In any other phase, the story stays as it is.` : undefined}
        onChange={(value) => onChange(value || null)}
      >
        <MenuItem value="">Does not advance</MenuItem>
        {sourceItems({ properties, storyPhases })}
      </SettingSelect>
    </SettingRow>
  )
}

const sourceItems = ({ properties, storyPhases }: StorySourceProps) => storySourceOptions(properties, storyPhases)
  .map(({ id, name, isPossible }) => <MenuItem key={id} value={id} disabled={!isPossible}>{name}</MenuItem>)

const nextName = (properties: StorySourceProps['properties'], phases: StoryPhase[]) => phaseAfter(phases, storySource(properties) ?? '')?.name
