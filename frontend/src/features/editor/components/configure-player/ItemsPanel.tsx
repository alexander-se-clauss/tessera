import AddIcon from '@mui/icons-material/Add'
import WarningIcon from '@mui/icons-material/WarningAmberRounded'
import { Box, Button, ButtonBase, Typography } from '@mui/material'
import type { Item } from '../../model/equipment'
import { isBroken, itemProblem } from '../../model/itemLinks'
import { sectionLabelSx } from '../../sprites/components/action/actionStyles'
import { dialogSecondaryButtonSx } from '../dialogButtonStyles'
import { ActionSettings } from './ActionSettings'
import { addItem, changeItem, removeItem } from './itemDraft'
import { ItemIcon } from './ItemIcon'
import { ItemSettings } from './ItemSettings'
import type { PlayerDraft } from './playerDraft'
import { rowSx } from './rowStyles'
import type { SpriteOption } from './types'

type ItemsPanelProps = {
  draft: PlayerDraft
  selectedItem: Item | null
  sprite: SpriteOption
  sprites: SpriteOption[]
  isAnimationInvalid: boolean
  onSelectItem: (id: string) => void
  onChange: (change: (draft: PlayerDraft) => PlayerDraft) => void
}

/** The items of the project with the settings of the selected one. */
export function ItemsPanel({ draft, selectedItem, sprite, sprites, isAnimationInvalid, onSelectItem, onChange }: ItemsPanelProps) {
  const { items } = draft.equipment
  const spriteIds = new Set(sprites.map(({ id }) => id))
  const create = () => {
    const added = addItem(draft)
    onChange(() => added.draft)
    onSelectItem(added.itemId)
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Typography sx={sectionLabelSx}>Items</Typography>
        {items.length === 0 && (
          <Typography sx={{ fontSize: 13, lineHeight: 1.5, color: 'text.secondary' }}>
            This project has no items. The player can walk, talk and collect things without one.
          </Typography>
        )}
        {items.length > 0 && (
          <Box role="group" aria-label="Items" sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, maxHeight: 232, overflowY: 'auto' }}>
            {items.map((item) => {
              const problem = itemProblem(item, draft, sprite.sprite.actions, spriteIds)
              return (
                <ButtonBase key={item.id} aria-pressed={item === selectedItem} onClick={() => onSelectItem(item.id)} sx={{ ...rowSx(item === selectedItem), flexShrink: 0 }}>
                  <ItemIcon item={item} sprites={sprites} />
                  <Box component="span" sx={{ flex: 1, minWidth: 0, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</Box>
                  {(isBroken(problem) || problem === 'missing_binding') && <WarningIcon titleAccess={problem === 'missing_binding' ? 'No animation' : 'Needs a repair'} sx={{ fontSize: 18, color: 'warning.main' }} />}
                </ButtonBase>
              )
            })}
          </Box>
        )}
        <Button startIcon={<AddIcon sx={{ fontSize: 16 }} />} onClick={create} sx={{ ...dialogSecondaryButtonSx, alignSelf: 'flex-start' }}>New item</Button>
      </Box>

      {selectedItem && (
        <>
          <ItemSettings
            key={selectedItem.id}
            item={selectedItem}
            sprites={sprites}
            isOwned={draft.loadout.ownedItemIds.includes(selectedItem.id)}
            onChange={(changes) => onChange((current) => changeItem(current, selectedItem.id, changes))}
            onRemove={() => onChange((current) => removeItem(current, selectedItem.id))}
          />
          <ActionSettings key={`${selectedItem.id}-action`} item={selectedItem} draft={draft} sprite={sprite} isAnimationInvalid={isAnimationInvalid} onChange={onChange} />
        </>
      )}
    </Box>
  )
}
