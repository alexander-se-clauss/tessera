import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material'
import { dialogPrimaryButtonSx, dialogSecondaryButtonSx } from '../../components/dialogButtonStyles'
import type { RunOutcome } from '../engine/types'

type Props = {
  outcome: RunOutcome
  canRestart: boolean
  onRestart: () => void
  onRespawn: () => void
  onClose: () => void
}

export function RunOutcomeDialog({ outcome, canRestart, onRestart, onRespawn, onClose }: Props) {
  const died = outcome.kind === 'death'
  return (
    <Dialog open maxWidth="xs" fullWidth disableRestoreFocus aria-labelledby="outcome-title" sx={{ zIndex: 10000 }}>
      <DialogTitle id="outcome-title">{died ? 'Game over' : 'Victory'}</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          {died ? 'Respawn to keep your progress, or restart from Game Start with a fresh inventory.' : outcome.message}
        </DialogContentText>
        {!canRestart && <DialogContentText>Place Game Start in the editor to enable Restart.</DialogContentText>}
      </DialogContent>
      <DialogActions>
        <Button sx={dialogSecondaryButtonSx} disabled={!canRestart} onClick={onRestart}>Restart</Button>
        <Button autoFocus sx={dialogPrimaryButtonSx} onClick={died ? onRespawn : onClose}>
          {died ? 'Respawn' : 'Return to editor'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
