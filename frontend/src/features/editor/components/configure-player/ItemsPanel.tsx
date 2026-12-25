import WarningIcon from '@mui/icons-material/WarningAmberRounded'
import { Box, ButtonBase, MenuItem, TextField, Typography } from '@mui/material'
import type { Item } from '../../model/equipment'
import { sectionLabelSx } from '../../sprites/components/action/actionStyles'
import { ItemIcon } from './ItemIcon'
import { fieldId, itemProblem, type PlayerDraft } from './playerDraft'
import { rowSx } from './rowStyles'
import type { SpriteOption } from './types'

type ItemsPanelProps = {
  draft: PlayerDraft
  selectedItem: Item | null
  sprite: SpriteOption
  sprites: SpriteOption[]
  /** The animation has to be chosen again before saving. */
  isAnimationInvalid: boolean
  onSelectItem: (id: string) => void
  onBind: (actionSetId: string, spriteActionId: string | null) => void
}

/** The items of the project, and which animation of the sprite belongs to the selected one. */
export function ItemsPanel({ draft, selectedItem, sprite, sprites, isAnimationInvalid, onSelectItem, onBind }: ItemsPanelProps) {
  const { items, actionSets } = draft.equipment
  const { actions } = sprite.sprite
  if (items.length === 0) {
    return (
      <Typography sx={{ fontSize: 13, lineHeight: 1.5, color: 'text.secondary' }}>
        This project has no items. The player can walk, talk and collect things without one.
      </Typography>
    )
  }

  const actionSet = actionSets.find(({ id }) => id === selectedItem?.actionSetId)
  const boundId = draft.loadout.actionBindings.find(({ actionSetId }) => actionSetId === actionSet?.id)?.spriteActionId ?? ''
  const isLost = boundId !== '' && !actions.some(({ id }) => id === boundId)

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Typography sx={sectionLabelSx}>Items</Typography>
        <Box role="group" aria-label="Items" sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, maxHeight: 232, overflowY: 'auto' }}>
          {items.map((item) => {
            const problem = itemProblem(item, draft, actions)
            return (
              <ButtonBase key={item.id} aria-pressed={item === selectedItem} onClick={() => onSelectItem(item.id)} sx={{ ...rowSx(item === selectedItem), flexShrink: 0 }}>
                <ItemIcon item={item} sprites={sprites} />
                <Box component="span" sx={{ flex: 1, minWidth: 0, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</Box>
                {problem && problem !== 'missing_action_set' && <WarningIcon titleAccess="No animation" sx={{ fontSize: 18, color: 'warning.main' }} />}
              </ButtonBase>
            )
          })}
        </Box>
      </Box>

      {selectedItem && actionSet && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          <Typography sx={sectionLabelSx}>Animation</Typography>
          <TextField
            select size="small" label={`Animation of ${sprite.name}`} value={boundId} error={isAnimationInvalid}
            onChange={({ target }) => onBind(actionSet.id, target.value || null)}
            helperText={isAnimationInvalid ? 'Choose an animation of this sprite, or none.' : `Every item with the action “${actionSet.name}” uses it.`}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true, SelectDisplayProps: { id: fieldId('animation') } } }}
          >
            <MenuItem value="">None</MenuItem>
            {actions.map(({ id, name }) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
            {isLost && <MenuItem value={boundId} disabled>Missing animation</MenuItem>}
          </TextField>
        </Box>
      )}
    </Box>
  )
}
