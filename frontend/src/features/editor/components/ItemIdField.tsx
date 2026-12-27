import { Box, MenuItem, TextField } from '@mui/material'
import { useId } from 'react'
import { itemKind, type ItemRef } from '../model/gameplayItems'
import type { Item } from '../model/equipment'
import type { SpriteOption } from './actor-settings/types'
import { ItemIcon } from './configure-player/ItemIcon'

/** The items that a creator can choose, and the sprites for their icons. */
export type ProjectItems = { items: Item[]; sprites: SpriteOption[] }

type ItemIdFieldProps = {
  value: ItemRef
  projectItems: ProjectItems
  onChange: (value: ItemRef) => void
}

/** Which item of the project or which quest item is meant. Shows nothing for items without an ID. */
export function ItemIdField({ value, projectItems: { items, sprites }, onChange }: ItemIdFieldProps) {
  const id = useId()
  const itemId = value.itemId ?? ''
  const kind = itemKind(value, items)

  if (kind === 'custom') {
    return (
      <TextField
        id={id} fullWidth label="Item ID" value={itemId}
        helperText="Quest items are not shown in the inventory."
        onChange={({ target }) => onChange({ itemType: 'custom', itemId: target.value || undefined })}
      />
    )
  }
  if (kind !== 'equipment') return null

  const chosen = items.find((item) => item.id === itemId)
  const isMissing = itemId !== '' && !chosen
  const hints = [
    isMissing && 'This item does not exist in the project.',
    items.length === 0 && 'Create items in Player → Configure player….',
  ].filter(Boolean)
  return (
    <TextField
      id={id} select label="Item" fullWidth disabled={items.length === 0} error={isMissing}
      value={itemId}
      onChange={({ target }) => onChange({ itemType: 'equipment', itemId: target.value })}
      helperText={hints.join(' ')}
      slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
    >
      {itemId === '' && <MenuItem value="" disabled>{items.length > 0 ? 'Choose an item' : 'No items'}</MenuItem>}
      {isMissing && <MenuItem value={itemId}>{`Missing: ${itemId}`}</MenuItem>}
      {items.map((item) => (
        <MenuItem key={item.id} value={item.id}>
          <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
            <ItemIcon item={item} sprites={sprites} size={24} />
            <Box component="span" sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</Box>
          </Box>
        </MenuItem>
      ))}
    </TextField>
  )
}
