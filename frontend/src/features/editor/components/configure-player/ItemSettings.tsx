import { Box, ButtonBase, Tooltip, Typography } from '@mui/material'
import { useState } from 'react'
import type { Item } from '../../model/equipment'
import { InspectorGroup } from '../InspectorGroup'
import { OptionsMenu } from '../OptionsMenu'
import { EQUIPMENT_LIMITS } from './itemDraft'
import { ItemIcon } from './ItemIcon'
import { RequiredTextField, SettingSwitch } from '../actor-settings/SettingFields'
import { SpriteIconDialog } from './SpriteIconDialog'
import type { SpriteOption } from '../actor-settings/types'
import type { PlayerGroups } from './playerDraft'

type ItemSettingsProps = {
  item: Item
  sprites: SpriteOption[]
  /** The player has it at the start of the game. */
  isOwned: boolean
  groups: PlayerGroups
  onChange: (changes: Partial<Omit<Item, 'id'>>) => void
  onRemove: () => void
}

const copyText = (text: string) => navigator.clipboard?.writeText(text) ?? Promise.reject(new Error('No clipboard'))

/** Menu icon, name, ID and skill of an item. */
export function ItemSettings({ item, sprites, isOwned, groups, onChange, onRemove }: ItemSettingsProps) {
  const [isPickingIcon, setIsPickingIcon] = useState(false)
  const isIconLost = item.icon !== null && !sprites.some(({ id }) => id === item.icon?.spriteId)

  return (
    <InspectorGroup
      title="Item" summary={item.name} problem={isIconLost ? 'repair' : null} {...groups('item')}
      actions={(
        <OptionsMenu
          label="Item options"
          options={[
            { label: 'Copy ID', doneLabel: 'Copied', hint: `${item.id} – enter this ID in a pickup to give the item. It never changes.`, onChoose: () => copyText(item.id) },
            { label: 'Delete item', isDestructive: true, confirmation: isOwned ? 'Also delete from the starting equipment?' : undefined, onChoose: onRemove },
          ]}
        />
      )}
    >
      {/* The icon takes the place of the label. */}
      <Box sx={{ display: 'grid', gridTemplateColumns: '68px minmax(0, 1fr)', gap: 1, alignItems: 'start' }}>
        <Tooltip title="Choose menu icon">
          <ButtonBase
            aria-label="Choose menu icon" onClick={() => setIsPickingIcon(true)}
            sx={{ width: 36, height: 36, borderRadius: '10px', background: 'rgba(255,255,255,0.055)', '&:hover': { background: 'rgba(255,255,255,0.09)' }, '&.Mui-focusVisible': { outline: '2px solid #5d9eff' } }}
          >
            <ItemIcon item={item} sprites={sprites} />
          </ButtonBase>
        </Tooltip>
        <RequiredTextField label="Item name" value={item.name} maxLength={EQUIPMENT_LIMITS.name} onChange={(name) => onChange({ name })} />
      </Box>
      {isIconLost && <Typography role="status" sx={{ fontSize: 12, color: 'warning.main' }}>The sprite of the icon was deleted. The item still works.</Typography>}
      <SettingSwitch label="Grants swimming" checked={item.grantsSwimming ?? false} onChange={(grantsSwimming) => onChange({ grantsSwimming })} />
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
    </InspectorGroup>
  )
}
