import { Button, Typography } from '@mui/material'
import type { LeaveRequest } from '../../hooks/useLeaveRequest'
import { AppDialog } from '../AppDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx } from '../dialogButtonStyles'

/** Asks before the editor is closed with changes that could not be saved. */
export function LeaveEditorDialog({ request }: { request: LeaveRequest | null }) {
  const stay = () => request?.stay()

  return (
    <AppDialog
      open={request !== null}
      onClose={stay}
      title="Leave without saving?"
      maxWidth="xs"
      actions={
        <>
          <Button onClick={stay} sx={dialogCancelButtonSx}>Stay</Button>
          <Button color="error" variant="contained" onClick={() => request?.leave()} sx={dialogPrimaryButtonSx}>
            Leave without saving
          </Button>
        </>
      }
    >
      <Typography sx={{ fontSize: 13, color: 'text.secondary', lineHeight: 1.5 }}>
        Your latest changes could not be saved. If you leave now, they are lost.
      </Typography>
    </AppDialog>
  )
}
