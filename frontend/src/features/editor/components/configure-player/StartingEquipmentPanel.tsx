import { Box, Button, ButtonBase, Checkbox, FormControlLabel, MenuItem, TextField, Typography } from '@mui/material'
import type { Item } from '../../model/equipment'
import { itemProblem } from '../../model/itemLinks'
import { CONTROLS, type SlotIndex, SLOTS } from '../../preview/engine/controls'
import { sectionLabelSx } from '../../sprites/components/action/actionStyles'
import { dialogSecondaryButtonSx } from '../dialogButtonStyles'
import { ItemIcon } from './ItemIcon'
import type { PlayerDraft } from './playerDraft'
import { rowSx } from './rowStyles'
import type { SpriteOption } from './types'

const keyOf = (slot: SlotIndex) => CONTROLS.useSlot[slot].toUpperCase()

type StartingEquipmentPanelProps = {
  draft: PlayerDraft
  slot: SlotIndex
  sprite: SpriteOption
  sprites: SpriteOption[]
  onSelectSlot: (slot: SlotIndex) => void
  onSetSlot: (slot: SlotIndex, itemId: string | null) => void
  onSetOwned: (itemId: string, isOwned: boolean) => void
  onShowItem: (itemId: string) => void
  onShowItems: () => void
}

/** What the player has at the start of the game. */
export function StartingEquipmentPanel({ draft, slot, sprite, sprites, onSelectSlot, onSetSlot, onSetOwned, onShowItem, onShowItems }: StartingEquipmentPanelProps) {
  const { equipment: { items }, loadout: { ownedItemIds, startingSlots } } = draft
  const ownedItems = items.filter(({ id }) => ownedItemIds.includes(id))
  const itemIn = (index: SlotIndex): Item | undefined => items.find(({ id }) => id === startingSlots[index])
  const selected = itemIn(slot)

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Typography sx={sectionLabelSx}>Slots</Typography>
        <Box role="group" aria-label="Slots" sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
          {SLOTS.map((index) => {
            const item = itemIn(index)
            return (
              <ButtonBase key={index} aria-pressed={slot === index} aria-label={`Slot ${keyOf(index)}: ${item?.name ?? 'Empty'}`} onClick={() => onSelectSlot(index)} sx={{ ...rowSx(slot === index), minHeight: 56, justifyContent: 'flex-start', minWidth: 0 }}>
                <Box component="kbd" sx={{ font: 'inherit', fontSize: 12, fontWeight: 600, px: 0.75, py: 0.25, borderRadius: '6px', background: 'rgba(255,255,255,0.08)' }}>{keyOf(index)}</Box>
                {item && <ItemIcon item={item} sprites={sprites} size={32} />}
                <Box component="span" sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', ...(!item && { color: 'rgba(220,230,245,0.42)' }) }}>{item?.name ?? 'Empty'}</Box>
              </ButtonBase>
            )
          })}
        </Box>
        <TextField
          select size="small" label={`Item in slot ${keyOf(slot)}`} value={selected?.id ?? ''}
          disabled={ownedItems.length === 0}
          helperText={ownedItems.length === 0 && items.length > 0 ? 'Choose the owned items first.' : undefined}
          slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
          onChange={({ target }) => onSetSlot(slot, target.value || null)}
        >
          <MenuItem value="">Empty</MenuItem>
          {ownedItems.map(({ id, name }) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
        </TextField>
        {selected && itemProblem(selected, draft, sprite.sprite.actions, new Set(sprites.map(({ id }) => id))) && (
          <Button onClick={() => onShowItem(selected.id)} sx={{ ...dialogSecondaryButtonSx, alignSelf: 'flex-start' }}>{`Set up ${selected.name}`}</Button>
        )}
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Typography sx={sectionLabelSx}>Owned at the start</Typography>
        {items.length === 0 ? (
          <>
            <Typography sx={{ fontSize: 13, lineHeight: 1.5, color: 'text.secondary' }}>This project has no items. The player starts with empty hands.</Typography>
            <Button onClick={onShowItems} sx={{ ...dialogSecondaryButtonSx, alignSelf: 'flex-start' }}>Create items</Button>
          </>
        ) : (
          <Box role="group" aria-label="Owned at the start" sx={{ display: 'flex', flexDirection: 'column', maxHeight: 280, overflowY: 'auto' }}>
            {items.map((item) => (
              <FormControlLabel
                key={item.id}
                control={<Checkbox size="small" checked={ownedItemIds.includes(item.id)} onChange={({ target }) => onSetOwned(item.id, target.checked)} />}
                label={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, fontSize: 13 }}><ItemIcon item={item} sprites={sprites} />{item.name}</Box>}
                sx={{ m: 0 }}
              />
            ))}
          </Box>
        )}
      </Box>
    </Box>
  )
}
