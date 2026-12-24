import { Button, Typography } from '@mui/material'
import { useState } from 'react'
import { useDialogAction } from '../../hooks/useDialogAction'
import type { ConflictChoice } from '../../hooks/useMapAutosave'
import type { GameMap } from '../../model/types'
import { AppDialog } from '../AppDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx, dialogSecondaryButtonSx } from '../dialogButtonStyles'

type MapConflictDialogProps = {
  open: boolean
  map: GameMap | null
  onClose: () => void
  onResolve: (mapId: number, choice: ConflictChoice) => Promise<void>
}

/** Asks which version of a map to keep after it was changed here and elsewhere. */
export function MapConflictDialog({ open, map, onClose, onResolve }: MapConflictDialogProps) {
  const [isResolving, setIsResolving] = useState(false)
  const { error, run } = useDialogAction(open ? map?.id : null, 'Could not resolve the conflict.')

  const resolve = async (choice: ConflictChoice) => {
    if (!map) return
    setIsResolving(true)
    await run(async () => {
      await onResolve(map.id, choice)
      onClose()
    })
    setIsResolving(false)
  }

  return (
    <AppDialog
      open={open}
      error={error}
      onClose={onClose}
      title="Map changed elsewhere"
      maxWidth="sm"
      actions={
        <>
          <Button onClick={onClose} sx={dialogCancelButtonSx}>Decide later</Button>
          <Button disabled={isResolving} onClick={() => void resolve('loadOther')} sx={{ ...dialogSecondaryButtonSx, ml: 'auto' }}>
            Discard my changes
          </Button>
          <Button disabled={isResolving} variant="contained" onClick={() => void resolve('keepMine')} sx={dialogPrimaryButtonSx}>
            Keep my changes
          </Button>
        </>
      }
    >
      <Typography sx={{ fontSize: 13, color: 'text.secondary', lineHeight: 1.5 }}>
        "{map?.name ?? 'This map'}" was changed elsewhere, for example in another browser tab. Your latest changes are not saved.
        Keep them to replace the other version, or discard them to load it.
      </Typography>
    </AppDialog>
  )
}
