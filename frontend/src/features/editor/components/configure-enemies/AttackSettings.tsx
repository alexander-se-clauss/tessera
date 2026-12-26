import { Typography } from '@mui/material'
import { canHit } from '../../model/enemyAttacks'
import type { SpriteAction } from '../../model/spriteActions'
import type { EnemyAttack } from '../../model/types'
import { hintSx } from '../actor-settings/panelStyles'
import { DecimalField, RequiredTextField, SettingRow, WholeNumberField } from '../actor-settings/SettingFields'
import type { GroupState } from '../actor-settings/useGroups'
import { InspectorGroup } from '../InspectorGroup'
import { OptionsMenu } from '../OptionsMenu'
import { attackLimits } from './attackDraft'

type AttackSettingsProps = {
  attack: EnemyAttack
  /** Those of the sprite. */
  actions: SpriteAction[]
  groups: GroupState<'attack'>
  onChange: (changes: Partial<Omit<EnemyAttack, 'id'>>) => void
  onDelete: () => void
}

/** What applies to the whole attack. */
export function AttackSettings({ attack, actions, groups, onChange, onDelete }: AttackSettingsProps) {
  return (
    <InspectorGroup
      title="Attack" summary={`${attack.range} ${attack.range === 1 ? 'tile' : 'tiles'}`} {...groups('attack')}
      actions={<OptionsMenu label="Attack options" options={[{ label: 'Delete attack', isDestructive: true, onChoose: onDelete }]} />}
    >
      <SettingRow label="Name">
        <RequiredTextField label="Attack name" value={attack.name} maxLength={attackLimits.name} onChange={(name) => onChange({ name })} />
      </SettingRow>
      <SettingRow label="Range">
        <DecimalField label="Attack range (tiles)" shortLabel="Tiles" value={attack.range} {...attackLimits.range} onChange={(range) => onChange({ range })} />
      </SettingRow>
      <SettingRow label="Cooldown">
        <WholeNumberField label="Cooldown (ms)" shortLabel="ms" value={attack.cooldown} {...attackLimits.cooldown} onChange={(cooldown) => onChange({ cooldown })} />
      </SettingRow>
      {!canHit(attack, actions) && (
        <Typography role="status" sx={{ ...hintSx, color: 'warning.main' }}>This attack never hits. Add a contact area to a step of an action.</Typography>
      )}
    </InspectorGroup>
  )
}
