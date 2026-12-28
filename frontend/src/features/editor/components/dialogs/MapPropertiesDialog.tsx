import { Box, Button, TextField } from '@mui/material'
import { useEffect, useState } from 'react'
import { useInitialFocus } from '../../hooks/useInitialFocus'
import { AppDialog } from '../AppDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx } from '../dialogButtonStyles'
import { SoundChoiceField } from '../../audio'
import type { ProjectSounds, SoundChoice } from '../../model/soundCues'
import type { GameMap, MapGroup } from '../../model/types'

type MapPropertiesDialogProps = {
  open: boolean
  error: string | null
  map: GameMap | null
  /** The group of the map. */
  group: MapGroup | null
  projectSounds: ProjectSounds
  onClose: () => void
  onSave: (name: string, music: SoundChoice | null) => Promise<void>
  onDelete: () => Promise<void>
}

export function MapPropertiesDialog({ open, error, map, group, projectSounds, onClose, onSave, onDelete }: MapPropertiesDialogProps) {
  const firstField = useInitialFocus(open)
  const [name, setName] = useState(map?.name ?? '')
  const [music, setMusic] = useState<SoundChoice | null>(map?.music ?? null)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setMusic(map?.music ?? null)
  }

  useEffect(() => {
    if (open) setName(map?.name ?? '')
  }, [open, map?.name])

  return (
    <AppDialog
      open={open}
      onClose={onClose}
      error={error}
      title="Map Properties"
      maxWidth="xs"
      actionsJustify="space-between"
      actions={
        <>
          <Button color="error" onClick={() => void onDelete()} disabled={!map} sx={{ height: 34, borderRadius: '5px' }}>Delete</Button>
          <Box sx={{ display: 'flex', gap: 0.75 }}>
            <Button onClick={onClose} sx={dialogCancelButtonSx}>Cancel</Button>
            <Button variant="contained" disabled={!name.trim()} onClick={() => void onSave(name.trim(), music)} sx={dialogPrimaryButtonSx}>Save</Button>
          </Box>
        </>
      }
    >
      <TextField inputRef={firstField} margin="dense" fullWidth label="Map name" slotProps={{ htmlInput: { maxLength: 120 } }} value={name} onChange={(e) => setName(e.target.value)} />
      {map && (
        <Box sx={{ mt: 2 }}>
          <SoundChoiceField
            projectId={map.projectId} cue="areaMusic" label="Music" value={music} projectSounds={projectSounds}
            outer={group ? { label: `As in “${group.name}”`, choice: group.music } : undefined} onChange={setMusic}
          />
        </Box>
      )}
    </AppDialog>
  )
}
