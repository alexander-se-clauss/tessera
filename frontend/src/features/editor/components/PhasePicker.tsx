import { Box, MenuItem, Typography } from '@mui/material'
import { STANDARD_PHASE_ID, STANDARD_PHASE_NAME, type StoryPhase } from '../model/story'
import { SettingSelect } from './actor-settings/SettingFields'

type PhasePickerProps = {
  /** The named phases. */
  phases: StoryPhase[]
  /** Null for the built-in phase. */
  phaseId: string | null
  onSelect: (phaseId: string | null) => void
}

/** Chooses the story phase in which all maps are shown and edited. A row above the list of maps. */
export function PhasePicker({ phases, phaseId, onSelect }: PhasePickerProps) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexShrink: 0, pl: 2.25, pr: 1.5, pb: 1.5 }}>
      <Typography component="span" sx={{ fontSize: 12, color: 'text.secondary' }}>Phase</Typography>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <SettingSelect label="Story phase" value={phaseId ?? STANDARD_PHASE_ID} onChange={(value) => onSelect(value === STANDARD_PHASE_ID ? null : value)}>
          <MenuItem value={STANDARD_PHASE_ID}>{STANDARD_PHASE_NAME}</MenuItem>
          {phases.map(({ id, name }) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
        </SettingSelect>
      </Box>
    </Box>
  )
}
