import { Box, FormControl, FormHelperText, InputLabel, MenuItem, Select, TextField, type SxProps, type Theme } from '@mui/material'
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
  sx?: SxProps<Theme>
  onChange: (value: ItemRef) => void
}

/** Which item of the project or which quest item is meant. Shows nothing for items without an ID. */
export function ItemIdField({ value, projectItems: { items, sprites }, sx, onChange }: ItemIdFieldProps) {
  const id = useId()
  const itemId = value.itemId ?? ''
  const kind = itemKind(value, items)

  if (kind === 'custom') {
    return (
      <TextField
        id={id} size="small" fullWidth label="Item ID" sx={sx} value={itemId}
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
    <FormControl size="small" fullWidth disabled={items.length === 0} error={isMissing} sx={sx}>
      <InputLabel id={id} shrink>Item</InputLabel>
      <Select
        labelId={id} label="Item" value={itemId} displayEmpty notched
        inputProps={{ 'aria-describedby': hints.length > 0 ? `${id}-hint` : undefined }}
        onChange={({ target }) => onChange({ itemType: 'equipment', itemId: target.value })}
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
      </Select>
      {hints.length > 0 && <FormHelperText id={`${id}-hint`}>{hints.join(' ')}</FormHelperText>}
    </FormControl>
  )
}
