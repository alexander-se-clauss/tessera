import { Button, Typography } from '@mui/material'
import { AppDialog } from '../../components/AppDialog'
import { dialogCancelButtonSx } from '../../components/dialogButtonStyles'

type DiscardChangesDialogProps = {
  open: boolean
  onKeep: () => void
  onDiscard: () => void
}

export function DiscardChangesDialog({ open, onKeep, onDiscard }: DiscardChangesDialogProps) {
  return (
    <AppDialog
      open={open}
      onClose={onKeep}
      title="Discard changes?"
      maxWidth="xs"
      actionsJustify="flex-end"
      actions={
        <>
          <Button onClick={onKeep} sx={dialogCancelButtonSx}>Keep editing</Button>
          <Button onClick={onDiscard} size="small" variant="contained" color="error">Discard</Button>
        </>
      }
    >
      <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
        Your changes to this sprite are not saved. This cannot be undone.
      </Typography>
    </AppDialog>
  )
}
