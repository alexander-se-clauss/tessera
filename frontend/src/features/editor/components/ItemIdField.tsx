import { MenuItem, TextField } from '@mui/material'
import { useId } from 'react'
import type { ItemRef } from '../model/gameplayItems'
import type { Item } from '../model/equipment'
import type { SpriteOption } from './actor-settings/types'
import { ItemIcon } from './configure-player/ItemIcon'
import { IconLabel } from './IconLabel'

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
  const isUnfinished = itemId.trim() === ''

  if (value.itemType === 'custom') {
    return (
      <TextField
        id={id} fullWidth label="Item ID" value={itemId} error={isUnfinished}
        helperText={`${isUnfinished ? 'Enter the ID of the quest item. ' : ''}Quest items are not shown in the inventory.`}
        onChange={({ target }) => onChange({ itemType: 'custom', itemId: target.value || undefined })}
      />
    )
  }
  if (value.itemType !== 'equipment') return null

  const chosen = items.find((item) => item.id === itemId)
  const isMissing = itemId !== '' && !chosen
  const hints = [
    isMissing && 'This item does not exist in the project.',
    isUnfinished && items.length > 0 && 'Choose an item.',
    items.length === 0 && 'Create items in Player → Configure player….',
  ].filter(Boolean)
  return (
    <TextField
      id={id} select label="Item" fullWidth disabled={items.length === 0} error={isMissing || isUnfinished}
      value={itemId}
      onChange={({ target }) => onChange({ itemType: 'equipment', itemId: target.value })}
      helperText={hints.join(' ')}
      slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
    >
      {itemId === '' && <MenuItem value="" disabled>{items.length > 0 ? 'Choose an item' : 'No items'}</MenuItem>}
      {isMissing && <MenuItem value={itemId}>{`Missing: ${itemId}`}</MenuItem>}
      {items.map((item) => (
        <MenuItem key={item.id} value={item.id}>
          <IconLabel icon={<ItemIcon item={item} sprites={sprites} size={24} />}>{item.name}</IconLabel>
        </MenuItem>
      ))}
    </TextField>
  )
}
