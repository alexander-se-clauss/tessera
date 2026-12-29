import { MenuItem, TextField } from '@mui/material'
import { phaseAfter, sourcePhases, type StoryPhase } from '../model/story'
import { storySource, storySourceProblem } from '../model/storyEvent'

type AdvanceStoryFieldsProps = {
  properties: Record<string, unknown>
  storyPhases: StoryPhase[]
  onChange: (fromPhase: string) => void
}

/** From which phase an event advances the story. The next phase follows from the order of the story. */
export function AdvanceStoryFields({ properties, storyPhases, onChange }: AdvanceStoryFieldsProps) {
  const source = storySource(properties)
  const sources = sourcePhases(storyPhases)
  const problem = storySourceProblem(properties, storyPhases)
  const next = source && phaseAfter(storyPhases, source)
  // A phase that has become the last one stays visible, but cannot be chosen again.
  const last = storyPhases.find(({ id }) => id === source && !sources.some((phase) => phase.id === id))
  const value = last || sources.some(({ id }) => id === source) ? source : ''
  return (
    <TextField
      select label="From phase" fullWidth value={value} error={problem !== null}
      helperText={problem ?? (next && `Goes on to “${next.name}”. Does nothing in any other phase.`)}
      onChange={({ target }) => onChange(target.value)}
    >
      {sources.map(({ id, name }) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
      {last && <MenuItem value={last.id} disabled>{last.name}</MenuItem>}
    </TextField>
  )
}
