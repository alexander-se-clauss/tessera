import { Box, Button, Typography } from '@mui/material'
import type { EventSaveState } from '../hooks/useEventSaves'
import type { MapSaveState } from '../hooks/useMapAutosave'

type SaveStatusProps = {
  state: MapSaveState
  eventState: EventSaveState
  onRetry: () => void
  onResolveConflict: () => void
}

/** Shows in the top bar whether the changes of the map and its events are stored. */
export function SaveStatus({ state, eventState, onRetry, onResolveConflict }: SaveStatusProps) {
  if (state.status === 'conflict') {
    return <Problem text={`"${state.map.name}" was changed elsewhere`} action="Resolve" onAction={onResolveConflict} />
  }

  const mapNames = state.status === 'failed' ? state.mapNames : []
  const { failedEventNames } = eventState
  const failed = [
    ...(mapNames.length > 0 ? [mapNames.length === 1 ? `"${mapNames[0]}"` : `${mapNames.length} maps`] : []),
    ...(failedEventNames.length > 0 ? [failedEventNames.length === 1 ? `event "${failedEventNames[0]}"` : `${failedEventNames.length} events`] : []),
  ]
  if (failed.length === 0) {
    return (
      <Typography sx={{ fontSize: 12, color: 'rgba(220,230,245,0.45)', whiteSpace: 'nowrap' }}>
        {state.status === 'saving' || eventState.isSaving ? 'Saving…' : 'Saved'}
      </Typography>
    )
  }

  return <Problem text={`Changes to ${failed.join(' and ')} are not saved`} action="Save again" onAction={onRetry} />
}

function Problem({ text, action, onAction }: { text: string; action: string; onAction: () => void }) {
  return (
    <Box role="alert" sx={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
      <Typography noWrap sx={{ fontSize: 12, color: 'error.main' }}>{text}</Typography>
      <Button size="small" onClick={onAction} sx={{ fontSize: 12, textTransform: 'none', flexShrink: 0, borderRadius: '8px' }}>
        {action}
      </Button>
    </Box>
  )
}
