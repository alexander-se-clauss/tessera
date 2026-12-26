import CopyIcon from '@mui/icons-material/ContentCopy'
import { Box, Button, IconButton, TextField, Tooltip, Typography } from '@mui/material'
import { useState } from 'react'
import type { Item } from '../../model/equipment'
import { sectionLabelSx } from '../../sprites/components/action/actionStyles'
import { dialogSecondaryButtonSx } from '../dialogButtonStyles'
import { RequiredTextField } from './DraftFields'
import { EQUIPMENT_LIMITS } from './itemDraft'
import { ItemIcon } from './ItemIcon'
import { SpriteIconDialog } from './SpriteIconDialog'
import type { SpriteOption } from './types'

type ItemSettingsProps = {
  item: Item
  sprites: SpriteOption[]
  /** The player has it at the start of the game. */
  isOwned: boolean
  onChange: (changes: Partial<Omit<Item, 'id'>>) => void
  onRemove: () => void
}

/** Name, menu icon and ID of an item. */
export function ItemSettings({ item, sprites, isOwned, onChange, onRemove }: ItemSettingsProps) {
  const [isPickingIcon, setIsPickingIcon] = useState(false)
  const [isConfirmingRemoval, setIsConfirmingRemoval] = useState(false)
  const [isCopied, setIsCopied] = useState(false)
  const isIconLost = item.icon !== null && !sprites.some(({ id }) => id === item.icon?.spriteId)

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Typography sx={sectionLabelSx}>Item</Typography>
      <RequiredTextField label="Item name" value={item.name} maxLength={EQUIPMENT_LIMITS.name} onChange={(name) => onChange({ name })} />
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Box sx={{ borderRadius: '10px', background: 'rgba(255,255,255,0.035)', p: 0.25 }}><ItemIcon item={item} sprites={sprites} size={32} /></Box>
        <Button onClick={() => setIsPickingIcon(true)} sx={dialogSecondaryButtonSx}>Choose menu icon</Button>
      </Box>
      {isIconLost && <Typography role="status" sx={{ fontSize: 12, color: 'warning.main' }}>The sprite of the icon was deleted. The item still works.</Typography>}
      <TextField
        size="small"
        label="Item ID"
        value={item.id}
        helperText="Enter this ID in a pickup to give the item. It never changes."
        slotProps={{
          input: {
            readOnly: true,
            endAdornment: (
              <Tooltip title={isCopied ? 'Copied' : 'Copy ID'} onClose={() => setIsCopied(false)}>
                <IconButton size="small" aria-label="Copy ID" onClick={() => void navigator.clipboard?.writeText(item.id).then(() => setIsCopied(true), () => undefined)}>
                  <CopyIcon sx={{ fontSize: 16 }} />
                </IconButton>
              </Tooltip>
            ),
          },
        }}
      />
      <Button color="error" onClick={() => (isOwned && !isConfirmingRemoval ? setIsConfirmingRemoval(true) : onRemove())} sx={{ alignSelf: 'flex-start' }}>
        {isOwned && isConfirmingRemoval ? 'Also delete from the starting equipment?' : 'Delete item'}
      </Button>
      {isPickingIcon && (
        <SpriteIconDialog
          title="Menu icon"
          emptyLabel="Use no icon"
          icon={item.icon}
          sprites={sprites}
          onClose={() => setIsPickingIcon(false)}
          onChoose={(icon) => {
            onChange({ icon })
            setIsPickingIcon(false)
          }}
        />
      )}
    </Box>
  )
}
