import { Box } from '@mui/material'
import { InspectorGroup } from '../InspectorGroup'
import { CollisionBoxControls } from '../actor-settings/CollisionBoxControls'
import { MovementSpeedControl } from '../actor-settings/MovementSpeedControl'
import { panelSx } from '../actor-settings/panelStyles'
import { SettingSwitch } from '../actor-settings/SettingFields'
import { clampSpeed, collisionErrors, speedText } from '../actor-settings/actorForm'
import { InvincibleTimeControl } from './InvincibleTimeControl'
import { invincibleDuration, invincibleDurationText, type PlayerConfigForm, pushDuration, walkingAreaForm } from './playerConfigForm'
import { PushDurationControl } from './PushDurationControl'
import { SpriteSelectControl } from '../actor-settings/SpriteSelectControl'
import type { SpriteOption } from '../actor-settings/types'
import { fieldId, type PlayerGroups } from './playerDraft'

type PlayerInspectorPanelProps = {
  /** The ones that the player can have. */
  sprites: SpriteOption[]
  form: PlayerConfigForm
  groups: PlayerGroups
  onChange: (changes: Partial<PlayerConfigForm>) => void
}

export function PlayerInspectorPanel({ sprites, form, groups, onChange }: PlayerInspectorPanelProps) {
  const speed = clampSpeed(form.moveSpeed)
  const invincible = invincibleDuration(form.invincibleDuration)
  const errors = collisionErrors(form)
  const walkingArea = walkingAreaForm(form)
  const walkingErrors = collisionErrors(walkingArea)
  return (
    <Box sx={panelSx}>
      <SpriteSelectControl label="Player sprite" id={fieldId('spriteId')} sprites={sprites} value={form.spriteId} onChange={(spriteId) => onChange({ spriteId })} />
      <InspectorGroup title="Movement" summary={speedText(speed)} {...groups('movement')}>
        <MovementSpeedControl value={speed} onChange={(value) => onChange({ moveSpeed: String(value) })} />
        <PushDurationControl value={pushDuration(form.pushDuration)} onChange={(value) => onChange({ pushDuration: String(value) })} />
        <SettingSwitch label="Can swim" checked={form.canSwim} onChange={(canSwim) => onChange({ canSwim })} />
      </InspectorGroup>
      <InspectorGroup title="Damage" summary={invincibleDurationText(invincible)} {...groups('damage')}>
        <InvincibleTimeControl value={invincible} onChange={(value) => onChange({ invincibleDuration: String(value) })} />
      </InspectorGroup>
      <InspectorGroup
        title="Collision box" summary={`${form.collisionWidth || '–'} × ${form.collisionHeight || '–'} px`}
        problem={Object.keys(errors).length > 0 ? 'correction' : null} {...groups('collision')}
      >
        <CollisionBoxControls form={form} errors={errors} onChange={onChange} fieldId={fieldId} />
      </InspectorGroup>
      <InspectorGroup
        title="Walking area" summary={`${walkingArea.collisionWidth || '–'} × ${walkingArea.collisionHeight || '–'} px`}
        problem={Object.keys(walkingErrors).length > 0 ? 'correction' : null} {...groups('walking')}
      >
        <CollisionBoxControls
          name="Walking area" form={walkingArea} errors={walkingErrors} fieldId={(field) => fieldId(`walking-${field}`)}
          onChange={(changes) => onChange({ walkingArea: { ...walkingArea, ...changes } })}
        />
      </InspectorGroup>
    </Box>
  )
}
