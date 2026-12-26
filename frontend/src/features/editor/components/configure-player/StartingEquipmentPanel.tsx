import { Box, Button, ButtonBase, Checkbox, FormControlLabel, MenuItem, Typography } from '@mui/material'
import type { Item } from '../../model/equipment'
import { itemProblem } from '../../model/itemLinks'
import type { CollisionBox } from '../../model/types'
import { CONTROLS, type SlotIndex, SLOTS } from '../../preview/engine/controls'
import { settingLabelSx } from '../../sprites/components/action/actionStyles'
import { sectionLabelSx } from '../assetDialogStyles'
import { dialogSecondaryButtonSx } from '../dialogButtonStyles'
import { ActionPreviewPanel } from './ActionPreviewPanel'
import { ItemIcon } from './ItemIcon'
import { hintSx, panelSx } from '../actor-settings/panelStyles'
import type { PlayerDraft } from './playerDraft'
import { rowSx } from '../actor-settings/rowStyles'
import { SettingRow, SettingSelect } from '../actor-settings/SettingFields'
import type { SpriteOption } from '../actor-settings/types'
import { useItemPreview } from './useItemPreview'

const keyOf = (slot: SlotIndex) => CONTROLS.useSlot[slot].toUpperCase()
const textSx = { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }

type StartingEquipmentPanelProps = {
  draft: PlayerDraft
  slot: SlotIndex
  sprite: SpriteOption
  sprites: SpriteOption[]
  collisionBox: CollisionBox
  onSelectSlot: (slot: SlotIndex) => void
  onSetSlot: (slot: SlotIndex, itemId: string | null) => void
  onSetOwned: (itemId: string, isOwned: boolean) => void
  onShowItem: (itemId: string) => void
  onShowItems: () => void
  onEditSprite: () => void
}

/** What the player has at the start of the game. */
export function StartingEquipmentPanel({ slot, onSelectSlot, onSetOwned, onShowItems, ...props }: StartingEquipmentPanelProps) {
  const { draft, sprites } = props
  const { equipment: { items }, loadout: { ownedItemIds, startingSlots } } = draft
  const itemIn = (index: SlotIndex): Item | null => items.find(({ id }) => id === startingSlots[index]) ?? null

  return (
    <>
      <Box sx={panelSx}>
        <Typography sx={sectionLabelSx}>Slots</Typography>
        <Box role="group" aria-label="Slots" sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, flexShrink: 0 }}>
          {SLOTS.map((index) => {
            const item = itemIn(index)
            return (
              <ButtonBase key={index} title={item?.name} aria-pressed={slot === index} aria-label={`Slot ${keyOf(index)}: ${item?.name ?? 'Empty'}`} onClick={() => onSelectSlot(index)} sx={{ ...rowSx(slot === index), justifyContent: 'flex-start' }}>
                <Box component="kbd" sx={{ font: 'inherit', fontSize: 12, fontWeight: 600, px: 0.75, borderRadius: '8px', background: 'rgba(255,255,255,0.08)' }}>{keyOf(index)}</Box>
                {item && <ItemIcon item={item} sprites={sprites} size={24} />}
                <Box component="span" sx={{ ...textSx, ...(!item && { color: 'text.secondary' }) }}>{item?.name ?? 'Empty'}</Box>
              </ButtonBase>
            )
          })}
        </Box>
        <Typography sx={{ ...sectionLabelSx, mt: 1 }}>Owned at the start</Typography>
        {items.length === 0 ? (
          <>
            <Typography sx={hintSx}>This project has no items. The player starts with empty hands.</Typography>
            <Button onClick={onShowItems} sx={{ ...dialogSecondaryButtonSx, alignSelf: 'flex-start', flexShrink: 0 }}>Create items</Button>
          </>
        ) : (
          <Box role="group" aria-label="Owned at the start" sx={{ display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
            {items.map((item) => (
              <FormControlLabel
                key={item.id}
                title={item.name}
                control={<Checkbox size="small" checked={ownedItemIds.includes(item.id)} onChange={({ target }) => onSetOwned(item.id, target.checked)} sx={{ ml: -1 }} />}
                label={<Box sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: 13 }}><ItemIcon item={item} sprites={sprites} size={24} /><Box component="span" sx={textSx}>{item.name}</Box></Box>}
                sx={{ m: 0, minWidth: 0, '& .MuiFormControlLabel-label': { minWidth: 0 } }}
              />
            ))}
          </Box>
        )}
      </Box>
      <SlotWorkspace key={startingSlots[slot]} {...props} slot={slot} item={itemIn(slot)} />
    </>
  )
}

/** Preview and settings of the selected slot. */
function SlotWorkspace({ slot, item, draft, sprite, sprites, collisionBox, onSetSlot, onShowItem, onEditSprite }: Omit<StartingEquipmentPanelProps, 'onSelectSlot' | 'onSetOwned' | 'onShowItems'> & { item: Item | null }) {
  const preview = useItemPreview({ item, draft, sprite, sprites })
  const { items } = draft.equipment
  const ownedItems = items.filter(({ id }) => draft.loadout.ownedItemIds.includes(id))
  const hasProblem = item !== null && itemProblem(item, draft, sprite.sprite.actions, new Set(sprites.map(({ id }) => id))) !== null

  return (
    <>
      <ActionPreviewPanel
        preview={preview} sprite={sprite} collisionBox={collisionBox}
        emptyText="This slot is empty. Its button does nothing until an item is assigned." onEditSprite={onEditSprite}
      />
      <Box sx={panelSx}>
        <Typography sx={sectionLabelSx}>{`Slot ${keyOf(slot)}`}</Typography>
        <SettingRow label="Item">
          <SettingSelect
            label={`Item in slot ${keyOf(slot)}`} value={item?.id ?? ''} disabled={ownedItems.length === 0}
            helperText={ownedItems.length === 0 && items.length > 0 ? 'Choose the owned items first.' : undefined}
            onChange={(id) => onSetSlot(slot, id || null)}
          >
            <MenuItem value="">Empty</MenuItem>
            {ownedItems.map(({ id, name }) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
          </SettingSelect>
        </SettingRow>
        {item && (
          <>
            {([['Action', preview.actionSet?.name], ['Animation', preview.usedAction?.name]] as const).map(([label, value]) => (
              <Box key={label} sx={{ display: 'grid', gridTemplateColumns: '68px minmax(0, 1fr)', gap: 1, fontSize: 13 }}>
                <Box sx={settingLabelSx}>{label}</Box>
                <Box sx={textSx}>{value ?? 'None'}</Box>
              </Box>
            ))}
            <Button title={item.name} onClick={() => onShowItem(item.id)} sx={{ ...dialogSecondaryButtonSx, alignSelf: 'flex-start', maxWidth: '100%', flexShrink: 0 }}>
              <Box component="span" sx={textSx}>{`${hasProblem ? 'Set up' : 'Edit'} ${item.name}`}</Box>
            </Button>
          </>
        )}
      </Box>
    </>
  )
}
