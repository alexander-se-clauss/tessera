import { Box, Button, MenuItem, TextField } from '@mui/material'
import { useEffect, useState } from 'react'
import { AppDialog } from '../../components/AppDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx } from '../../components/dialogButtonStyles'
import { useDialogAction } from '../../hooks/useDialogAction'
import { useInitialFocus } from '../../hooks/useInitialFocus'

type TilesetType = 'background' | 'object'

type CreateTilesetDialogProps = {
  open: boolean
  /** Preselected when the dialog opens. */
  initialType?: TilesetType
  onClose: () => void
  onCreate: (payload: { name: string; type: TilesetType; tileWidth: number; tileHeight: number }) => Promise<void>
}

export function CreateTilesetDialog({ open, initialType, onClose, onCreate }: CreateTilesetDialogProps) {
  const { error, run } = useDialogAction(open, 'Could not create the tileset.')
  const firstField = useInitialFocus(open)
  const [name, setName] = useState('')
  const [type, setType] = useState<TilesetType>('background')
  useEffect(() => {
    if (open && initialType) setType(initialType)
  }, [initialType, open])
  const [tileWidth, setTileWidth] = useState(16)
  const [tileHeight, setTileHeight] = useState(16)
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (!name.trim()) return
    setSaving(true)
    try {
      await onCreate({
        name: name.trim(),
        type,
        tileWidth: Math.max(8, Math.min(64, tileWidth || 16)),
        tileHeight: Math.max(8, Math.min(64, tileHeight || 16)),
      })
      setName('')
      setType('background')
      setTileWidth(16)
      setTileHeight(16)
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppDialog
      open={open}
      onClose={onClose}
      title="New Tileset"
      error={error}
      maxWidth="xs"
      actions={
        <>
          <Button onClick={onClose} sx={dialogCancelButtonSx}>Cancel</Button>
          <Button variant="contained" disabled={!name.trim() || saving} onClick={() => void run(submit)} sx={dialogPrimaryButtonSx}>
            Create
          </Button>
        </>
      }
    >
      <Box sx={{ display: 'grid', gap: 2 }}>
        <TextField inputRef={firstField} label="Name" value={name} onChange={(event) => setName(event.target.value)} />
        <TextField select label="Type" value={type} onChange={(event) => setType(event.target.value as TilesetType)}>
          <MenuItem value="background">Background</MenuItem>
          <MenuItem value="object">Object</MenuItem>
        </TextField>
        <TextField label="Tile width" type="number" value={tileWidth} onChange={(event) => setTileWidth(Number(event.target.value))} />
        <TextField label="Tile height" type="number" value={tileHeight} onChange={(event) => setTileHeight(Number(event.target.value))} />
      </Box>
    </AppDialog>
  )
}
