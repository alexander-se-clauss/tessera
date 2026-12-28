import { MenuItem } from '@mui/material'
import { SettingRow, SettingSelect, WholeNumberField } from '../actor-settings/SettingFields'
import type { SpriteOption } from '../actor-settings/types'
import type { GroupState } from '../actor-settings/useGroups'
import { HudIcon } from '../HudIcon'
import { InspectorGroup } from '../InspectorGroup'
import { type AttackEntry, attackLimits } from './attackDraft'
import { fieldId } from './enemyDraft'

type EntrySettingsProps = {
  entry: AttackEntry
  sprite: SpriteOption
  /** The animation has to be chosen again before saving. */
  isInvalid: boolean
  groups: GroupState<'entry'>
  onChange: (entry: AttackEntry) => void
}

/** The selected action or pause of a sequence. Its contact areas are a group of their own. */
export function EntrySettings({ entry, sprite, isInvalid, groups, onChange }: EntrySettingsProps) {
  if (entry.type === 'pause') {
    return (
      <InspectorGroup title="Pause" summary={`${entry.duration} ms`} {...groups('entry')}>
        <SettingRow label="Duration">
          <WholeNumberField label="Pause (ms)" shortLabel="ms" value={entry.duration} {...attackLimits.pause} onChange={(duration) => onChange({ ...entry, duration })} />
        </SettingRow>
      </InspectorGroup>
    )
  }
  const { actions } = sprite.sprite
  const action = actions.find(({ id }) => id === entry.spriteActionId)
  return (
    <InspectorGroup title="Action" summary={action?.name ?? 'Missing animation'} problem={isInvalid ? 'correction' : action ? null : 'repair'} {...groups('entry')}>
      <SettingRow label="Animation">
        <SettingSelect
          label={`Animation of ${sprite.name}`} id={fieldId('attackAnimation')} value={entry.spriteActionId} error={isInvalid}
          onChange={(spriteActionId) => onChange({ ...entry, spriteActionId })}
          helperText={actions.length === 0 ? `${sprite.name} has no actions. Add one to the sprite, or delete the attack.` : isInvalid ? 'Choose an animation of this sprite.' : undefined}
        >
          {actions.map(({ id, name }) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
          {!action && <MenuItem value={entry.spriteActionId} disabled>Missing animation</MenuItem>}
        </SettingSelect>
      </SettingRow>
      <SettingRow label="Damage">
        <WholeNumberField label="Damage (half hearts)" shortLabel="Half hearts" icon={<HudIcon name="halfHeart" size={16} />} value={entry.damage} {...attackLimits.damage} onChange={(damage) => onChange({ ...entry, damage })} />
      </SettingRow>
    </InspectorGroup>
  )
}
