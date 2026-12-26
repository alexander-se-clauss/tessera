import { Button, Typography } from '@mui/material'
import { AppDialog } from '../AppDialog'
import { dialogCancelButtonSx } from '../dialogButtonStyles'

type DiscardChangesDialogProps = {
  open: boolean
  /** What was changed, such as "sprite". */
  subject: string
  onKeep: () => void
  onDiscard: () => void
}

export function DiscardChangesDialog({ open, subject, onKeep, onDiscard }: DiscardChangesDialogProps) {
  return (
    <AppDialog
      open={open}
      onClose={onKeep}
      title="Discard changes?"
      maxWidth="xs"
      actions={
        <>
          <Button onClick={onKeep} sx={dialogCancelButtonSx}>Keep editing</Button>
          <Button onClick={onDiscard} size="small" variant="contained" color="error">Discard</Button>
        </>
      }
    >
      <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
        Your changes to this {subject} are not saved. This cannot be undone.
      </Typography>
    </AppDialog>
  )
}
