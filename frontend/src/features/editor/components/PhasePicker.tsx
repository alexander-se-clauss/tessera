import { Box, MenuItem, Typography } from '@mui/material'
import { STANDARD_PHASE_ID, STANDARD_PHASE_NAME, type StoryPhase } from '../model/story'
import type { EditorTab } from '../model/types'
import { SettingSelect } from './actor-settings/SettingFields'
import { EditorToolbar } from './EditorToolbar'

/** What the tab edits is not part of a phase. */
const SHARED_TEXT: Partial<Record<EditorTab, string>> = {
  background: 'Tiles are the same in all phases.',
  events: 'Events are the same in all phases.',
}

type PhasePickerProps = {
  /** The named phases. */
  phases: StoryPhase[]
  /** Null for the built-in phase. */
  phaseId: string | null
  activeTab: EditorTab
  onSelect: (phaseId: string | null) => void
}

/** Chooses the story phase in which the map is shown and edited. Floats at the top of the canvas, which keeps `CANVAS_TOOLS_SPACE` free there. */
export function PhasePicker({ phases, phaseId, activeTab, onSelect }: PhasePickerProps) {
  const sharedText = SHARED_TEXT[activeTab]
  return (
    <EditorToolbar sx={{ position: 'absolute', zIndex: 3, top: 16, left: '50%', transform: 'translateX(-50%)', maxWidth: 'calc(100% - 32px)' }}>
      <Typography component="span" sx={{ pl: 1, fontSize: 13, color: 'text.secondary' }}>Phase</Typography>
      <Box sx={{ width: 180, flexShrink: 0 }}>
        <SettingSelect label="Story phase" value={phaseId ?? STANDARD_PHASE_ID} onChange={(value) => onSelect(value === STANDARD_PHASE_ID ? null : value)}>
          <MenuItem value={STANDARD_PHASE_ID}>{STANDARD_PHASE_NAME}</MenuItem>
          {phases.map(({ id, name }) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
        </SettingSelect>
      </Box>
      {sharedText && <Typography component="span" noWrap sx={{ pr: 1, fontSize: 12, color: 'text.secondary' }}>{sharedText}</Typography>}
    </EditorToolbar>
  )
}
