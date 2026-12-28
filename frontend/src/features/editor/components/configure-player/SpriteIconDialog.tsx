import { Box, Button, MenuItem, TextField, Typography } from '@mui/material'
import { useState } from 'react'
import { getSpriteFrameSourceRect } from '../../model/sprite'
import { PositionRow } from '../../sprites/components/inspector/PositionRow'
import { PreviewArea } from '../../sprites/components/inspector/PreviewArea'
import { useLoadedImage } from '../../sprites/hooks/useLoadedImage'
import { ItemIcon } from './ItemIcon'
import type { Item } from '../../model/equipment'
import { SpriteFramePicker } from '../../sprites/components/SingleFramePicker'
import type { SelectionMode } from '../../sprites/hooks/useFrameSelection'
import { AppDialog } from '../AppDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx } from '../dialogButtonStyles'
import { SpriteLabel } from '../actor-settings/SpriteLabel'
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
  const [picked, setPicked] = useState(icon?.spriteId === spriteId ? icon : null)
  const [selectionMode, setSelectionMode] = useState<SelectionMode>('single')
  const sprite = sprites.find(({ id }) => id === spriteId)?.sprite

  const image = useLoadedImage(sprite?.imageUrl ?? '')
  const frame = picked?.frame
  const origin = sprite && frame && getSpriteFrameSourceRect(
    { ...frame, offsetX: 0, offsetY: 0 }, sprite.baseFrameWidth, sprite.baseFrameHeight,
  )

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
      <TextField select label="Sheet" value={spriteId ?? ''} onChange={({ target }) => {
        setSpriteId(Number(target.value))
        setPicked(null)
      }} sx={{ alignSelf: 'flex-start', minWidth: 220, mt: 1 }}>
        {sprites.map(({ id, name, previewFrame }) => <MenuItem key={id} value={id}><SpriteLabel name={name} frame={previewFrame} /></MenuItem>)}
      </TextField>
      <Box sx={{ flex: 1, minHeight: 0, mt: 1.5, display: 'flex', gap: 2 }}>
        <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <SpriteFramePicker
            key={spriteId}
            sprite={sprite}
            frame={frame ?? null}
            onPick={(frame) => { if (spriteId !== undefined) setPicked({ spriteId, frame }) }}
            onClear={() => setPicked(null)}
            selectionMode={selectionMode}
            onSetSelectionMode={setSelectionMode}
          />
        </Box>
        {sprite && (
          <Box sx={{ width: 280, display: 'flex', flexDirection: 'column', gap: 1.5, overflowY: 'auto' }}>
            <PreviewArea height={192} data-testid="icon-preview">
              {picked
                ? <ItemIcon item={{ icon: picked }} sprites={sprites} size={128} />
                : <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Select a frame</Typography>}
            </PreviewArea>
            {picked && frame && origin && image && (
              <PositionRow
                caption="Offset" label="Offset" x={frame.offsetX} y={frame.offsetY}
                min={{ x: -origin.x, y: -origin.y }}
                max={{ x: image.naturalWidth - origin.width - origin.x, y: image.naturalHeight - origin.height - origin.y }}
                onChange={({ x = frame.offsetX, y = frame.offsetY }) =>
                  setPicked({ ...picked, frame: { ...frame, offsetX: x, offsetY: y } })}
              />
            )}
            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Blocked colors from Import Sprites</Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {sprite.blockedColors.length === 0 && <Typography sx={{ fontSize: 12 }}>None</Typography>}
              {sprite.blockedColors.map((color) => (
                <Box key={color} sx={{ display: 'flex', alignItems: 'center', gap: 0.5, fontSize: 12 }}>
                  <Box sx={{ bgcolor: color, width: 16, height: 16, borderRadius: '8px' }} />
                  {color}
                </Box>
              ))}
            </Box>
          </Box>
        )}
      </Box>
    </AppDialog>
  )
}
