import { Button, TextField } from '@mui/material'
import { useState } from 'react'
import { useDialogAction } from '../../hooks/useDialogAction'
import { useInitialFocus } from '../../hooks/useInitialFocus'
import { AppDialog } from '../AppDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx } from '../dialogButtonStyles'

type CreateProjectDialogProps = {
  open: boolean
  isCreating: boolean
  onClose: () => void
  onCreate: (name: string, description: string) => Promise<void>
}

export function CreateProjectDialog({ open, isCreating, onClose, onCreate }: CreateProjectDialogProps) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')

  const { error, run } = useDialogAction(open, 'Could not create the project.')
  const firstField = useInitialFocus(open)

  const handleClose = () => {
    setName('')
    setDescription('')
    onClose()
  }

  const handleCreate = () => run(async () => {
    await onCreate(name.trim(), description.trim())
    handleClose()
  })

  return (
    <AppDialog
      open={open}
      error={error}
      onClose={handleClose}
      title="Create project"
      maxWidth="sm"
      actions={
        <>
          <Button onClick={handleClose} sx={dialogCancelButtonSx}>Cancel</Button>
          <Button
            variant="contained"
            disabled={isCreating || !name.trim()}
            onClick={handleCreate}
            sx={dialogPrimaryButtonSx}
          >
            Create
          </Button>
        </>
      }
    >
      <TextField inputRef={firstField} margin="dense" fullWidth label="Project name" value={name} onChange={(e) => setName(e.target.value)} />
      <TextField margin="dense" fullWidth label="Description" multiline minRows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
    </AppDialog>
  )
}
