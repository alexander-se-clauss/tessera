import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded'
import { Button, IconButton, Tooltip, Typography } from '@mui/material'
import { useState } from 'react'
import { requestErrorMessage } from '../../model/requestErrorMessage'
import type { Tileset } from '../../model/types'
import { useDeleteTilesetMutation } from '../../tilesets'
import { AppDialog } from '../AppDialog'
import { dialogCancelButtonSx } from '../dialogButtonStyles'

export function DeleteSpriteButton({ sprite }: { sprite: Tileset }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Tooltip title="Delete sprite">
        <IconButton aria-label={`Delete sprite ${sprite.name}`} onClick={() => setOpen(true)}>
          <DeleteOutlineRoundedIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      {open && <DeleteSpriteDialog sprite={sprite} onClose={() => setOpen(false)} />}
    </>
  )
}

function DeleteSpriteDialog({ sprite, onClose }: { sprite: Tileset; onClose: () => void }) {
  const [remove, { isLoading, error }] = useDeleteTilesetMutation()

  const confirm = async () => {
    const result = await remove({ tilesetId: sprite.id, projectId: sprite.projectId })
    if (!result.error) onClose()
  }

  return (
    <AppDialog
      open
      title={`Delete “${sprite.name}”?`}
      maxWidth="xs"
      onClose={() => { if (!isLoading) onClose() }}
      error={error && requestErrorMessage('Could not delete the sprite.', error)}
      actions={
        <>
          <Button disabled={isLoading} onClick={onClose} sx={dialogCancelButtonSx}>Cancel</Button>
          <Button disabled={isLoading} onClick={confirm} size="small" variant="contained" color="error">
            {isLoading ? 'Deleting…' : 'Delete'}
          </Button>
        </>
      }
    >
      <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
        This permanently deletes the sprite and its animations from this project.
      </Typography>
    </AppDialog>
  )
}
