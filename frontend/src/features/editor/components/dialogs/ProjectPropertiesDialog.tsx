import MapIcon from '@mui/icons-material/Map'
import { Box, Button, MenuItem, TextField, Typography } from '@mui/material'
import { useEffect, useState } from 'react'
import { AppDialog } from '../AppDialog'
import { IconLabel } from '../IconLabel'
import { dialogCancelButtonSx, dialogPrimaryButtonSx } from '../dialogButtonStyles'
import type { EntryPoint, GameMap, Project } from '../../model/types'

type ProjectPropertiesDialogProps = {
  open: boolean
  error: string | null
  activeProject: Project | null
  maps: GameMap[]
  onClose: () => void
  onSave: (entryPoint: EntryPoint | null) => Promise<void>
}

export function ProjectPropertiesDialog({ open, error, activeProject, maps, onClose, onSave }: ProjectPropertiesDialogProps) {
  const [entryPointMapId, setEntryPointMapId] = useState<number | ''>(activeProject?.entryPoint?.mapId ?? '')
  const [entryPointX, setEntryPointX] = useState(activeProject?.entryPoint ? String(activeProject.entryPoint.x) : '')
  const [entryPointY, setEntryPointY] = useState(activeProject?.entryPoint ? String(activeProject.entryPoint.y) : '')

  useEffect(() => {
    if (open) {
      const ep = activeProject?.entryPoint ?? null
      setEntryPointMapId(ep?.mapId ?? '')
      setEntryPointX(ep ? String(ep.x) : '')
      setEntryPointY(ep ? String(ep.y) : '')
    }
  }, [open, activeProject?.entryPoint])

  const map = maps.find(candidate => candidate.id === entryPointMapId)
  const x = Number(entryPointX)
  const y = Number(entryPointY)
  const validX = map && entryPointX !== '' && Number.isInteger(x) && x >= 0 && x < map.width
  const validY = map && entryPointY !== '' && Number.isInteger(y) && y >= 0 && y < map.height

  return (
    <AppDialog
      open={open}
      onClose={onClose}
      error={error}
      title="Project Properties"
      maxWidth="sm"
      actionsJustify="space-between"
      actions={
        <>
          <Button color="error" onClick={() => void onSave(null)} disabled={!activeProject?.entryPoint} sx={{ height: 34, borderRadius: '5px' }}>Clear</Button>
          <Box sx={{ display: 'flex', gap: 0.75 }}>
            <Button onClick={onClose} sx={dialogCancelButtonSx}>Cancel</Button>
            <Button
              variant="contained"
              disabled={!validX || !validY}
              onClick={() => {
                if (!map || !validX || !validY) return
                // The direction is edited in the Events tab.
                const facing = activeProject?.entryPoint?.facing
                void onSave({ mapId: map.id, x, y, ...(facing && { facing }) })
              }}
              sx={dialogPrimaryButtonSx}
            >
              Save
            </Button>
          </Box>
        </>
      }
    >
      <Typography sx={{ fontSize: 12, fontWeight: 600, color: 'text.secondary', mb: 1.5, mt: 0.5 }}>Entry Point</Typography>
      <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 2 }}>
        The cell where the player spawns when starting the game. Saved with the project.
      </Typography>
      <TextField select label="Map" fullWidth margin="dense" value={entryPointMapId} onChange={(e) => setEntryPointMapId(e.target.value === '' ? '' : Number(e.target.value))}>
        <MenuItem value=""><em>None</em></MenuItem>
        {maps.map((map) => (
          <MenuItem key={map.id} value={map.id}><IconLabel icon={<MapIcon />}>{map.name}</IconLabel></MenuItem>
        ))}
      </TextField>
      <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
        <TextField
          label="X" type="number" fullWidth
          value={entryPointX}
          onChange={(e) => setEntryPointX(e.target.value)}
          error={Boolean(map && !validX)}
          helperText={map && !validX ? `Enter a whole number from 0 to ${map.width - 1}.` : undefined}
          slotProps={{ htmlInput: { min: 0, max: map ? map.width - 1 : undefined, step: 1 } }}
        />
        <TextField
          label="Y" type="number" fullWidth
          value={entryPointY}
          onChange={(e) => setEntryPointY(e.target.value)}
          error={Boolean(map && !validY)}
          helperText={map && !validY ? `Enter a whole number from 0 to ${map.height - 1}.` : undefined}
          slotProps={{ htmlInput: { min: 0, max: map ? map.height - 1 : undefined, step: 1 } }}
        />
      </Box>
      {activeProject?.entryPoint ? (
        <Typography sx={{ mt: 2, fontSize: 12, color: 'text.secondary' }}>
          Current: map {activeProject.entryPoint.mapId} — ({activeProject.entryPoint.x}, {activeProject.entryPoint.y})
        </Typography>
      ) : (
        <Typography sx={{ mt: 2, fontSize: 12, color: 'text.disabled' }}>No entry point set.</Typography>
      )}
    </AppDialog>
  )
}
