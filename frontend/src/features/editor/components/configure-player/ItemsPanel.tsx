import AddIcon from '@mui/icons-material/Add'
import { Box, Button, ButtonBase, IconButton, Tooltip, Typography } from '@mui/material'
import { OwnSoundFields, ownSoundsSummary, type SoundProject } from '../../audio'
import type { Item } from '../../model/equipment'
import { type ContactAreas, setContactArea } from '../../model/contactAreas'
import type { Rect } from '../../model/itemActions'
import { isBroken, itemProblem } from '../../model/itemLinks'
import type { CollisionBox } from '../../model/types'
import { sectionLabelSx } from '../assetDialogStyles'
import { dialogSecondaryButtonSx } from '../dialogButtonStyles'
import { InspectorGroup } from '../InspectorGroup'
import { ProblemMark } from '../ProblemMark'
import { ActionSettings } from './ActionSettings'
import { ContactAreaControls } from '../actor-settings/ContactAreaControls'
import { addItem, changeActionSet, changeBehavior, changeItem, removeItem } from './itemDraft'
import { ItemIcon } from './ItemIcon'
import { ItemPreviewPanel } from './ItemPreviewPanel'
import { ItemSettings } from './ItemSettings'
import { hintSx, panelSx } from '../actor-settings/panelStyles'
import type { PlayerDraft, PlayerGroups } from './playerDraft'
import { rowSx } from '../actor-settings/rowStyles'
import type { SpriteOption } from '../actor-settings/types'
import { useItemPreview } from './useItemPreview'

type ItemsPanelProps = {
  project: SoundProject
  draft: PlayerDraft
  selectedItem: Item | null
  sprite: SpriteOption
  sprites: SpriteOption[]
  collisionBox: CollisionBox
  isAnimationInvalid: boolean
  groups: PlayerGroups
  onSelectItem: (id: string) => void
  onChange: (change: (draft: PlayerDraft) => PlayerDraft) => void
  onEditSprite: () => void
}

/** The items of the project, with the preview and the settings of the selected one. */
export function ItemsPanel({ selectedItem, onSelectItem, ...props }: ItemsPanelProps) {
  const { draft, sprite, sprites, onChange } = props
  const { items } = draft.equipment
  const spriteIds = new Set(sprites.map(({ id }) => id))
  const create = () => {
    const added = addItem(draft)
    onChange(() => added.draft)
    onSelectItem(added.itemId)
  }

  return (
    <>
      <Box sx={panelSx}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 24, flexShrink: 0 }}>
          <Typography sx={sectionLabelSx}>Items</Typography>
          <Tooltip title="New item">
            <IconButton size="small" aria-label="New item" onClick={create} sx={{ width: 28, height: 28, color: '#8b949e' }}><AddIcon sx={{ fontSize: 18 }} /></IconButton>
          </Tooltip>
        </Box>
        {items.length === 0 ? (
          <Typography sx={hintSx}>This project has no items. The player can walk, talk and collect things without one.</Typography>
        ) : (
          <Box role="group" aria-label="Items" sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, minHeight: 0, maxHeight: { xs: 232, md: 'none' }, overflowY: 'auto', scrollbarWidth: 'thin' }}>
            {items.map((item) => {
              const problem = itemProblem(item, draft, sprite.sprite.actions, spriteIds)
              return (
                <ButtonBase key={item.id} title={item.name} aria-pressed={item === selectedItem} onClick={() => onSelectItem(item.id)} sx={{ ...rowSx(item === selectedItem), flexShrink: 0 }}>
                  <ItemIcon item={item} sprites={sprites} size={24} />
                  <Box component="span" sx={{ flex: 1, minWidth: 0, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</Box>
                  {isBroken(problem) ? <ProblemMark problem="repair" /> : problem === 'missing_binding' && <ProblemMark problem="no_animation" />}
                </ButtonBase>
              )
            })}
          </Box>
        )}
      </Box>
      <ItemWorkspace key={selectedItem?.id} {...props} item={selectedItem} onCreate={create} />
    </>
  )
}

/** Preview and inspector. They share the shown direction and step, which start again for each item. */
function ItemWorkspace({ project, item, draft, sprite, sprites, collisionBox, isAnimationInvalid, groups, onChange, onEditSprite, onCreate }: Omit<ItemsPanelProps, 'selectedItem' | 'onSelectItem'> & { item: Item | null; onCreate: () => void }) {
  const preview = useItemPreview({ item, draft, sprite, sprites })
  const { actionSet, step, mirroredSide } = preview
  const changeAreas = (change: (areas: ContactAreas) => ContactAreas) => {
    if (!actionSet) return
    preview.holdStep()
    onChange((current) => changeActionSet(current, actionSet.id, (set) => changeBehavior(set, { contactAreas: change(set.behavior.contactAreas) })))
  }
  /** An area belongs to the side with the steps, so it cannot be changed on the mirrored one. */
  const changeArea = step && !mirroredSide ? (area: Rect | null) => changeAreas((current) => setContactArea(current, step.id, area)) : undefined

  return (
    <>
      <ItemPreviewPanel
        preview={preview} sprite={sprite} collisionBox={collisionBox} emptyText="Without an item, the player only moves."
        onEditSprite={onEditSprite} onChangeArea={changeArea} hidesLostAreas
      />
      <Box sx={panelSx}>
        {item ? (
          <>
            <ItemSettings
              item={item} sprites={sprites} isOwned={draft.loadout.ownedItemIds.includes(item.id)} groups={groups}
              onChange={(changes) => onChange((current) => changeItem(current, item.id, changes))}
              onRemove={() => onChange((current) => removeItem(current, item.id))}
            />
            <InspectorGroup title="Item sounds" summary={ownSoundsSummary(item.sounds)} {...groups('itemSounds')}>
              <OwnSoundFields
                project={project} cues={['treasure', 'itemUse']} labels={{ treasure: 'Player receives it', itemUse: 'It is used' }} value={item.sounds}
                onChange={(sounds) => onChange((current) => changeItem(current, item.id, { sounds }))}
              />
            </InspectorGroup>
            <ActionSettings key={item.actionSetId} project={project} item={item} draft={draft} sprite={sprite} isAnimationInvalid={isAnimationInvalid} groups={groups} onChange={onChange} />
            <ContactAreaControls preview={preview} groups={groups} onChangeAreas={changeAreas} onChangeArea={changeArea} />
          </>
        ) : (
          <>
            <Typography sx={hintSx}>An item has a name, an icon and an action, such as a sword that hits.</Typography>
            <Button startIcon={<AddIcon sx={{ fontSize: 16 }} />} onClick={onCreate} sx={{ ...dialogSecondaryButtonSx, alignSelf: 'flex-start' }}>New item</Button>
          </>
        )}
      </Box>
    </>
  )
}
