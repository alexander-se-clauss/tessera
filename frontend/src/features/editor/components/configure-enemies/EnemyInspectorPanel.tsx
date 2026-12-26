import { Box, Typography } from '@mui/material'
import { clampSpeed, collisionErrors, speedText } from '../actor-settings/actorForm'
import { CollisionBoxControls } from '../actor-settings/CollisionBoxControls'
import { MovementSpeedControl } from '../actor-settings/MovementSpeedControl'
import { panelSx } from '../actor-settings/panelStyles'
import { RequiredTextField, SettingRow } from '../actor-settings/SettingFields'
import { SpriteSelectControl } from '../actor-settings/SpriteSelectControl'
import type { SpriteOption } from '../actor-settings/types'
import type { GroupState } from '../actor-settings/useGroups'
import { sectionLabelSx } from '../assetDialogStyles'
import { InspectorGroup } from '../InspectorGroup'
import { OptionsMenu } from '../OptionsMenu'
import { type EnemyForm, type EnemyGroupId, fieldId, MAX_NAME_LENGTH } from './enemyDraft'

type EnemyInspectorPanelProps = {
  sprites: SpriteOption[]
  form: EnemyForm
  groups: GroupState<EnemyGroupId>
  onChange: (changes: Partial<EnemyForm>) => void
  onDuplicate: () => void
  onDelete: () => void
}

/** The settings of one enemy type. */
export function EnemyInspectorPanel({ sprites, form, groups, onChange, onDuplicate, onDelete }: EnemyInspectorPanelProps) {
  const speed = clampSpeed(form.moveSpeed)
  const errors = collisionErrors(form)
  return (
    <Box sx={panelSx}>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, flexShrink: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 28 }}>
          <Typography sx={sectionLabelSx}>Enemy</Typography>
          <OptionsMenu
            label="Enemy options"
            options={[
              { label: 'Duplicate enemy', onChoose: onDuplicate },
              { label: 'Delete enemy', isDestructive: true, confirmation: `Delete "${form.name}"? This cannot be undone.`, onChoose: onDelete },
            ]}
          />
        </Box>
        <SettingRow label="Name">
          <RequiredTextField label="Enemy name" value={form.name} maxLength={MAX_NAME_LENGTH} onChange={(name) => onChange({ name })} />
        </SettingRow>
        <SpriteSelectControl label="Enemy sprite" id={fieldId('spriteId')} sprites={sprites} value={form.spriteId} onChange={(spriteId) => onChange({ spriteId })} />
      </Box>
      <InspectorGroup title="Movement" summary={speedText(speed)} {...groups('movement')}>
        <MovementSpeedControl value={speed} onChange={(value) => onChange({ moveSpeed: String(value) })} />
      </InspectorGroup>
      <InspectorGroup
        title="Collision box" summary={`${form.collisionWidth || '–'} × ${form.collisionHeight || '–'} px`}
        problem={Object.keys(errors).length > 0 ? 'correction' : null} {...groups('collision')}
      >
        <CollisionBoxControls form={form} errors={errors} onChange={onChange} fieldId={fieldId} />
      </InspectorGroup>
    </Box>
  )
}
