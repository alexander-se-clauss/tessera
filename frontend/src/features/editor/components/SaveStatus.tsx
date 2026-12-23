import { Box, Button, Typography } from '@mui/material'
import type { MapSaveState } from '../hooks/useMapAutosave'

type SaveStatusProps = {
  state: MapSaveState
  onRetry: () => void
}

/** Shows in the top bar whether the changes of the map are stored. */
export function SaveStatus({ state, onRetry }: SaveStatusProps) {
  if (state.status !== 'failed') {
    return (
      <Typography sx={{ fontSize: 12, color: 'rgba(220,230,245,0.45)', whiteSpace: 'nowrap' }}>
        {state.status === 'saving' ? 'Saving…' : 'Saved'}
      </Typography>
    )
  }

  const { mapNames } = state
  return (
    <Box role="alert" sx={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
      <Typography noWrap sx={{ fontSize: 12, color: 'error.main' }}>
        {mapNames.length === 1 ? `Changes to "${mapNames[0]}" are not saved` : `Changes to ${mapNames.length} maps are not saved`}
      </Typography>
      <Button size="small" onClick={onRetry} sx={{ fontSize: 12, textTransform: 'none', flexShrink: 0, borderRadius: '8px' }}>
        Save again
      </Button>
    </Box>
  )
}
