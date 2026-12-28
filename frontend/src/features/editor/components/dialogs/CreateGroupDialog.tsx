import { Button, MenuItem, TextField, Typography } from '@mui/material'
import { useState } from 'react'
import { useDialogAction } from '../../hooks/useDialogAction'
import { useInitialFocus } from '../../hooks/useInitialFocus'
import { AppDialog } from '../AppDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx } from '../dialogButtonStyles'
import { GroupTypeIcon } from '../GroupTypeIcon'
import { IconLabel } from '../IconLabel'
import type { MapGroup, MapGroupType } from '../../model/types'

const TYPES: ReadonlyArray<[MapGroupType, string]> = [['world', 'World'], ['dungeon', 'Dungeon'], ['area', 'Area']]

type CreateGroupDialogProps = {
  open: boolean
  isCreating: boolean
  mapGroups: MapGroup[]
  onClose: () => void
  onCreate: (name: string, type: MapGroupType) => Promise<void>
}

export function CreateGroupDialog({ open, isCreating, mapGroups, onClose, onCreate }: CreateGroupDialogProps) {
  const firstField = useInitialFocus(open)
  const { error, run } = useDialogAction(open, 'Could not create the group.')
  const [name, setName] = useState('')
  const [type, setType] = useState<MapGroupType>('world')

  const handleClose = () => {
    setName('')
    setType('world')
    onClose()
  }

  return (
    <AppDialog
      open={open}
      error={error}
      onClose={handleClose}
      title="Create map group"
      maxWidth="xs"
      actions={
        <>
          <Button onClick={handleClose} sx={dialogCancelButtonSx}>Cancel</Button>
          <Button
            variant="contained"
            onClick={() => void run(async () => {
              await onCreate(name.trim(), type)
              handleClose()
            })}
            disabled={isCreating || !name.trim()}
            sx={dialogPrimaryButtonSx}
          >
            Create
          </Button>
        </>
      }
    >
      <TextField inputRef={firstField} margin="dense" fullWidth label="Group name" slotProps={{ htmlInput: { maxLength: 120 } }} value={name} onChange={(e) => setName(e.target.value)} />
      <TextField select label="Type" fullWidth margin="dense" value={type} onChange={(e) => setType(e.target.value as MapGroupType)}>
        {TYPES.map(([value, label]) => <MenuItem key={value} value={value}><IconLabel icon={<GroupTypeIcon type={value} size={20} />}>{label}</IconLabel></MenuItem>)}
      </TextField>
      {type === 'world' && mapGroups.some((g) => g.type === 'world') && (
        <Typography sx={{ mt: 1, fontSize: 12, color: 'warning.main' }}>
          A world group already exists. Only one world group is recommended.
        </Typography>
      )}
    </AppDialog>
  )
}
