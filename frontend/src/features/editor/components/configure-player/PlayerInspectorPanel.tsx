import { Box } from '@mui/material'
import { InspectorGroup } from '../InspectorGroup'
import { CollisionBoxControls } from './CollisionBoxControls'
import { MovementSpeedControl } from './MovementSpeedControl'
import { panelSx } from './panelStyles'
import { collisionErrors, playerSpeed, type PlayerConfigForm, pushDuration, speedText } from './playerConfigForm'
import { PushDurationControl } from './PushDurationControl'
import { SpriteSelectControl } from './SpriteSelectControl'
import type { SpriteOption } from './types'
import type { GroupState } from './useGroups'

type PlayerInspectorPanelProps = {
  sprites: SpriteOption[]
  form: PlayerConfigForm
  groups: GroupState
  onChange: (changes: Partial<PlayerConfigForm>) => void
}

export function PlayerInspectorPanel({ sprites, form, groups, onChange }: PlayerInspectorPanelProps) {
  const speed = playerSpeed(form.moveSpeed)
  const errors = collisionErrors(form)
  return (
    <Box sx={panelSx}>
      <SpriteSelectControl sprites={sprites} value={form.spriteId} onChange={(spriteId) => onChange({ spriteId })} />
      <InspectorGroup title="Movement" summary={speedText(speed)} {...groups('movement')}>
        <MovementSpeedControl value={speed} onChange={(value) => onChange({ moveSpeed: String(value) })} />
        <PushDurationControl value={pushDuration(form.pushDuration)} onChange={(value) => onChange({ pushDuration: String(value) })} />
      </InspectorGroup>
      <InspectorGroup
        title="Collision box" summary={`${form.collisionWidth || '–'} × ${form.collisionHeight || '–'} px`}
        problem={Object.keys(errors).length > 0 ? 'correction' : null} {...groups('collision')}
      >
        <CollisionBoxControls form={form} errors={errors} onChange={onChange} />
      </InspectorGroup>
    </Box>
  )
}
