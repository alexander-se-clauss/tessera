import AddIcon from '@mui/icons-material/Add'
import DeleteIcon from '@mui/icons-material/DeleteOutlined'
import { Box, MenuItem, Typography } from '@mui/material'
import { SettingSelect, WholeNumberField } from '../components/actor-settings/SettingFields'
import { HeaderButton } from '../components/configure-enemies/HeaderButton'
import { ItemTypeLabel } from '../components/GameItemIcon'
import { ItemIdField, type ProjectItems } from '../components/ItemIdField'
import { canRequest, type DialogItem, isCounted, MAX_RUPEES } from '../model/dialog'
import { GAMEPLAY_ITEM_OPTIONS, itemKind } from '../model/gameplayItems'

type DialogItemListProps = {
  /** What happens to the items, such as "Player gives". */
  label: string
  items: DialogItem[]
  /** Leaves out what a player can only receive. */
  isRequest?: boolean
  projectItems: ProjectItems
  onChange: (items: DialogItem[]) => void
}

/** The items that a dialog checks, takes or gives. */
export function DialogItemList({ label, items, isRequest = false, projectItems, onChange }: DialogItemListProps) {
  const options = GAMEPLAY_ITEM_OPTIONS.filter(({ value }) => !isRequest || canRequest(value))
  const change = (index: number, next: DialogItem) => onChange(items.map((item, position) => (position === index ? next : item)))
  return (
    <Box role="group" aria-label={label} sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', height: 28 }}>
        <Typography sx={{ fontSize: 13, mr: 'auto' }}>{label}</Typography>
        <HeaderButton label={`${label}: add item`} onClick={() => onChange([...items, { itemType: 'rupee', amount: 1 }])}><AddIcon sx={{ fontSize: 18 }} /></HeaderButton>
      </Box>
      {items.map((item, index) => {
        const { amount, itemType, itemId } = item
        const kind = itemKind(item, projectItems.items)
        const name = `${label}, item ${index + 1}`
        return (
          <Box key={index} sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: isCounted(kind) ? 'minmax(0, 1fr) 92px 24px' : 'minmax(0, 1fr) 24px', gap: 1, alignItems: 'start' }}>
              <SettingSelect
                label={name} value={kind}
                onChange={(next) => change(index, { itemType: next, amount: isCounted(next) ? amount : 1 })}
              >
                {options.map((option) => <MenuItem key={option.value} value={option.value}><ItemTypeLabel option={option} /></MenuItem>)}
              </SettingSelect>
              {isCounted(kind) && <WholeNumberField label={`${name}, amount`} value={amount} min={1} max={MAX_RUPEES} onChange={(next) => change(index, { ...item, amount: next })} />}
              <Box sx={{ py: '6px' }}>
                <HeaderButton label={`${name}: remove`} onClick={() => onChange(items.filter((_, position) => position !== index))}><DeleteIcon sx={{ fontSize: 16 }} /></HeaderButton>
              </Box>
            </Box>
            <ItemIdField value={{ itemType, itemId }} projectItems={projectItems} onChange={(next) => change(index, { ...next, amount })} />
          </Box>
        )
      })}
    </Box>
  )
}
