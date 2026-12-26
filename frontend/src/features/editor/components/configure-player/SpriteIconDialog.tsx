import { Box, Button, MenuItem, TextField } from '@mui/material'
import { useState } from 'react'
import type { Item } from '../../model/equipment'
import { SpriteFramePicker } from '../../sprites/components/SingleFramePicker'
import type { SelectionMode } from '../../sprites/hooks/useFrameSelection'
import { AppDialog } from '../AppDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx } from '../dialogButtonStyles'
import type { SpriteOption } from '../actor-settings/types'

type SpriteIconDialogProps = {
  title: string
  /** For the button that confirms the choice of no frame. */
  emptyLabel: string
  icon: Item['icon']
  sprites: SpriteOption[]
  onClose: () => void
  onChoose: (icon: Item['icon']) => void
}

/** Picks an icon from the sheet of any sprite. It is mounted while it is open. */
export function SpriteIconDialog({ title, emptyLabel, icon, sprites, onClose, onChoose }: SpriteIconDialogProps) {
  const [spriteId, setSpriteId] = useState(sprites.some(({ id }) => id === icon?.spriteId) ? icon?.spriteId : sprites[0]?.id)
  const [picked, setPicked] = useState(icon)
  const [selectionMode, setSelectionMode] = useState<SelectionMode>('single')
  const sprite = sprites.find(({ id }) => id === spriteId)?.sprite

  return (
    <AppDialog
      open
      onClose={onClose}
      title={title}
      maxWidth="md"
      height="min(640px, 90vh)"
      actionsJustify="flex-end"
      actions={
        <>
          <Button onClick={onClose} sx={dialogCancelButtonSx}>Cancel</Button>
          <Button variant="contained" onClick={() => onChoose(picked)} sx={dialogPrimaryButtonSx}>{picked ? 'Use icon' : emptyLabel}</Button>
        </>
      }
    >
      <TextField select size="small" label="Sheet" value={spriteId ?? ''} onChange={({ target }) => setSpriteId(Number(target.value))} sx={{ alignSelf: 'flex-start', minWidth: 220, mt: 1 }}>
        {sprites.map(({ id, name }) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
      </TextField>
      {/* The picker takes the height that is left. */}
      <Box sx={{ flex: 1, minHeight: 0, mt: 1.5, display: 'flex', flexDirection: 'column' }}>
        <SpriteFramePicker
          key={spriteId}
          sprite={sprite}
          frame={picked?.spriteId === spriteId ? picked?.frame ?? null : null}
          onPick={(frame) => { if (spriteId !== undefined) setPicked({ spriteId, frame }) }}
          onClear={() => setPicked(null)}
          selectionMode={selectionMode}
          onSetSelectionMode={setSelectionMode}
        />
      </Box>
    </AppDialog>
  )
}
