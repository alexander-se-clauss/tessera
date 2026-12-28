import AddIcon from '@mui/icons-material/Add'
import { IconButton, MenuItem, Tooltip } from '@mui/material'
import { OwnSoundFields, ownSoundsSummary, type SoundProject } from '../../audio'
import type { Item } from '../../model/equipment'
import { InspectorGroup } from '../InspectorGroup'
import { OptionsMenu } from '../OptionsMenu'
import { addActionSet, changeActionSet, changeBehavior, changeItem, duplicateActionSet, EQUIPMENT_LIMITS, removeActionSet } from './itemDraft'
import { bindAction, fieldId, type PlayerDraft, type PlayerGroups } from './playerDraft'
import { RequiredTextField, SettingRow, SettingSelect, WholeNumberField } from '../actor-settings/SettingFields'
import type { SpriteOption } from '../actor-settings/types'

type ActionSettingsProps = {
  project: SoundProject
  item: Item
  draft: PlayerDraft
  sprite: SpriteOption
  /** The animation has to be chosen again before saving. */
  isAnimationInvalid: boolean
  groups: PlayerGroups
  onChange: (change: (draft: PlayerDraft) => PlayerDraft) => void
}

/** What the item does. Several items can share an action. */
export function ActionSettings({ project, item, draft, sprite, isAnimationInvalid, groups, onChange }: ActionSettingsProps) {
  const { items, actionSets } = draft.equipment
  const { actions } = sprite.sprite
  const actionSet = actionSets.find(({ id }) => id === item.actionSetId)
  const sharing = actionSet ? items.filter(({ id, actionSetId }) => id !== item.id && actionSetId === actionSet.id) : []
  const boundId = draft.loadout.actionBindings.find(({ actionSetId }) => actionSetId === actionSet?.id)?.spriteActionId ?? ''
  const isLost = boundId !== '' && !actions.some(({ id }) => id === boundId)

  return (
    <>
      <InspectorGroup
        title="Action" summary={actionSet?.name ?? 'None'} {...groups('action')}
        problem={isAnimationInvalid ? 'correction' : isLost ? 'repair' : actionSet && boundId === '' ? 'no_animation' : null}
        actions={actionSet && (
          <OptionsMenu
            label="Action options"
            options={[
              { label: 'Use a copy', hint: 'Changes no longer apply to other items.', onChoose: () => onChange((current) => duplicateActionSet(current, item.id)) },
              {
                label: 'Delete action', isDestructive: true, confirmation: sharing.length > 0 ? `Delete for ${sharing.length + 1} items?` : undefined,
                onChoose: () => onChange((current) => removeActionSet(current, actionSet.id)),
              },
            ]}
          />
        )}
      >
        <SettingRow label="Action" columns="minmax(0, 1fr) 28px">
          <SettingSelect
            label="Action of the item" value={actionSet?.id ?? ''}
            onChange={(id) => onChange((current) => changeItem(current, item.id, { actionSetId: id || null }))}
            helperText={sharing.length > 0 ? `Shared with ${sharing.map(({ name }) => name).join(', ')}. Changes apply to all of them.` : undefined}
          >
            <MenuItem value="">None</MenuItem>
            {actionSets.map(({ id, name }) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
          </SettingSelect>
          <Tooltip title="New action">
            <IconButton size="small" aria-label="New action" onClick={() => onChange((current) => addActionSet(current, item.id))} sx={{ width: 28, height: 28, mt: 0.5, color: '#8b949e' }}>
              <AddIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Tooltip>
        </SettingRow>

        {actionSet && (
          <>
            <SettingRow label="Name">
              <RequiredTextField
                label="Action name" value={actionSet.name} maxLength={EQUIPMENT_LIMITS.name}
                onChange={(name) => onChange((current) => changeActionSet(current, actionSet.id, (set) => ({ ...set, name })))}
              />
            </SettingRow>
            <SettingRow label="Animation">
              <SettingSelect
                label={`Animation of ${sprite.name}`} id={fieldId('animation')} value={boundId} error={isAnimationInvalid}
                onChange={(id) => onChange((current) => ({ ...current, loadout: bindAction(current.loadout, actionSet.id, id || null) }))}
                helperText={isAnimationInvalid
                  ? 'Choose an animation of this sprite, or none.'
                  : actions.length === 0 ? `${sprite.name} has no actions. Add one with “Edit sprite”.` : undefined}
              >
                <MenuItem value="">None</MenuItem>
                {actions.map(({ id, name }) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
                {isLost && <MenuItem value={boundId} disabled>Missing animation</MenuItem>}
              </SettingSelect>
            </SettingRow>
            <SettingRow label="Contact" columns="minmax(0, 1fr) minmax(0, 1fr)">
              <Tooltip describeChild title="Objects react to this tag.">
                <span>
                  <RequiredTextField
                    label="Contact tag" shortLabel="Tag" value={actionSet.behavior.contactTag} maxLength={EQUIPMENT_LIMITS.name}
                    onChange={(contactTag) => onChange((current) => changeActionSet(current, actionSet.id, (set) => changeBehavior(set, { contactTag })))}
                  />
                </span>
              </Tooltip>
              <WholeNumberField
                label="Damage" shortLabel="Damage" value={actionSet.behavior.damage} min={0} max={EQUIPMENT_LIMITS.damage}
                onChange={(damage) => onChange((current) => changeActionSet(current, actionSet.id, (set) => changeBehavior(set, { damage })))}
              />
            </SettingRow>
          </>
        )}
      </InspectorGroup>
      {actionSet && (
        <InspectorGroup title="Action sounds" summary={ownSoundsSummary(actionSet.sounds)} {...groups('sounds')}>
          <OwnSoundFields
            project={project} cues={['swing', 'wallStrike', 'block']} value={actionSet.sounds}
            onChange={(sounds) => onChange((current) => changeActionSet(current, actionSet.id, (set) => ({ ...set, sounds })))}
          />
        </InspectorGroup>
      )}
    </>
  )
}
