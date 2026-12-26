import { Box, MenuItem, Typography } from '@mui/material'
import { clampSpeed, collisionErrors, speedText } from '../actor-settings/actorForm'
import { CollisionBoxControls } from '../actor-settings/CollisionBoxControls'
import { MovementSpeedControl } from '../actor-settings/MovementSpeedControl'
import { panelSx } from '../actor-settings/panelStyles'
import { RequiredTextField, SettingRow, SettingSelect, WholeNumberField } from '../actor-settings/SettingFields'
import { SpriteSelectControl } from '../actor-settings/SpriteSelectControl'
import type { SpriteOption } from '../actor-settings/types'
import type { GroupState } from '../actor-settings/useGroups'
import { sectionLabelSx } from '../assetDialogStyles'
import { InspectorGroup } from '../InspectorGroup'
import { OptionsMenu } from '../OptionsMenu'
import { type EnemyForm, type EnemyGroupId, fieldId, MAX_NAME_LENGTH, type PatrolAxis, wayLimits } from './enemyDraft'

const MOVEMENTS: Record<EnemyForm['movement'], string> = { stand: 'Stand', wander: 'Wander', patrol: 'Patrol' }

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
      <InspectorGroup title="Movement" summary={form.movement === 'stand' ? MOVEMENTS.stand : `${MOVEMENTS[form.movement]}, ${speedText(speed)}`} {...groups('movement')}>
        <SettingRow label="On its own">
          <SettingSelect label="Movement" value={form.movement} onChange={(movement) => onChange({ movement: movement as EnemyForm['movement'] })}>
            {Object.entries(MOVEMENTS).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
          </SettingSelect>
        </SettingRow>
        {form.movement === 'wander' && (
          <SettingRow label="Radius">
            <WholeNumberField label="Wander radius (tiles)" shortLabel="Tiles" value={form.wanderRadius} {...wayLimits} onChange={(wanderRadius) => onChange({ wanderRadius })} />
          </SettingRow>
        )}
        {form.movement === 'patrol' && (
          <SettingRow label="Way" columns="1fr 96px">
            <SettingSelect label="Patrol direction" value={form.patrolAxis} onChange={(axis) => onChange({ patrolAxis: axis as PatrolAxis })}>
              <MenuItem value="horizontal">Horizontal</MenuItem>
              <MenuItem value="vertical">Vertical</MenuItem>
            </SettingSelect>
            <WholeNumberField label="Patrol distance (tiles)" shortLabel="Tiles" value={form.patrolDistance} {...wayLimits} onChange={(patrolDistance) => onChange({ patrolDistance })} />
          </SettingRow>
        )}
        {form.movement !== 'stand' && <MovementSpeedControl value={speed} onChange={(value) => onChange({ moveSpeed: String(value) })} />}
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
