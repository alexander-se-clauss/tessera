import EditIcon from '@mui/icons-material/Edit'
import { Box, Button, MenuItem, Switch, Typography } from '@mui/material'
import { SoundChoiceField } from '../audio'
import { SettingRow, SettingSelect, WholeNumberField } from '../components/actor-settings/SettingFields'
import { SpriteLabel } from '../components/actor-settings/SpriteLabel'
import { PlacementDrops } from '../components/PlacementDrops'
import { dialogSecondaryButtonSx } from '../components/dialogButtonStyles'
import type { EnemyObstacle } from '../model/enemies'
import { isSentByObject, MAX_ENEMY_TRIGGER_ID, unusedTriggerId } from '../model/triggerIds'
import { KEEP_ROOM_MUSIC, type ProjectSounds, type SoundChoice } from '../model/soundCues'
import type { EnemyReturn, EnemyType, GameMap, MapEvent, PlacedEnemy } from '../model/types'
import { sectionLabelSx, SendsTriggerSection } from '../objects'
import { DirectionPicker } from '../sprites/components/DirectionPicker'
import type { EnemyLook } from './enemyLooks'

const RETURNS: Record<EnemyReturn, string> = { never: 'Never', on_room_exit: 'On leaving the map', on_respawn: 'On respawn' }

const OBSTACLE_TEXT: Record<EnemyObstacle, string> = {
  solid: 'This enemy stands in something solid. Move it to a free place.',
  border: 'The collision box of this enemy reaches over the border of the map.',
}

type EnemyInstanceEditorProps = {
  enemy: PlacedEnemy
  enemyTypes: EnemyType[]
  looks: ReadonlyMap<string, EnemyLook>
  map: Pick<GameMap, 'projectId' | 'width' | 'height' | 'objects' | 'enemies'>
  mapEvents: MapEvent[]
  obstacle: EnemyObstacle | null
  projectSounds: ProjectSounds
  /** The one of the map, for enemies that are no boss. */
  fightMusic: SoundChoice | null
  onUpdate: (enemyId: string, changes: Partial<Omit<PlacedEnemy, 'id'>>) => void
  onEditType: (enemyTypeId: string) => void
}

/** Edits an enemy on the map. All other settings belong to its type. */
export function EnemyInstanceEditor({ enemy, enemyTypes, looks, map, mapEvents, obstacle, projectSounds, fightMusic, onUpdate, onEditType }: EnemyInstanceEditorProps) {
  const enemyType = enemyTypes.find(({ id }) => id === enemy.enemyTypeId)
  const triggerId = enemy.triggerId ?? null
  const senders = triggerId ? map.enemies.filter((other) => other.triggerId === triggerId).length : 0
  const labelOf = ({ id, name }: EnemyType) => <SpriteLabel name={name} frame={looks.get(id)?.frames.down ?? null} />
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {obstacle && <Typography role="status" sx={{ fontSize: 12, lineHeight: 1.5, color: 'warning.main' }}>{OBSTACLE_TEXT[obstacle]}</Typography>}
      <SettingRow label="Type">
        <SettingSelect
          label="Enemy type" value={enemyType?.id ?? ''} error={!enemyType} renderValue={() => enemyType ? labelOf(enemyType) : 'Choose an enemy'}
          onChange={(enemyTypeId) => onUpdate(enemy.id, { enemyTypeId })}
        >
          {enemyTypes.map((type) => <MenuItem key={type.id} value={type.id}>{labelOf(type)}</MenuItem>)}
        </SettingSelect>
      </SettingRow>
      <SettingRow label="Position" columns="1fr 1fr">
        <WholeNumberField label="Column" shortLabel="X" value={enemy.x} min={0} max={map.width - 1} onChange={(x) => onUpdate(enemy.id, { x })} />
        <WholeNumberField label="Row" shortLabel="Y" value={enemy.y} min={0} max={map.height - 1} onChange={(y) => onUpdate(enemy.id, { y })} />
      </SettingRow>
      <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Start direction</Typography>
      <DirectionPicker selected={enemy.facing} onSelect={(facing) => onUpdate(enemy.id, { facing })} status={() => 'ready'} />
      <SettingRow label="Returns">
        <SettingSelect label="Returns" value={enemy.returns} onChange={(returns) => onUpdate(enemy.id, { returns: returns as EnemyReturn })}>
          {Object.entries(RETURNS).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
        </SettingSelect>
      </SettingRow>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Typography sx={sectionLabelSx}>Drops</Typography>
        <PlacementDrops key={enemy.id} defaults={enemyType?.config.drops} source="the enemy type" own={enemy.drops} onChange={(drops) => onUpdate(enemy.id, { drops })} />
      </Box>
      <SendsTriggerSection
        triggerId={triggerId}
        isTaken={triggerId !== null && isSentByObject(triggerId, map.objects)}
        maxLength={MAX_ENEMY_TRIGGER_ID}
        onSwitch={(isOn) => onUpdate(enemy.id, { triggerId: isOn ? unusedTriggerId(map.objects, mapEvents, map.enemies) : null })}
        onChangeId={(next) => onUpdate(enemy.id, { triggerId: next })}
      >
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
          {senders > 1
            ? `Sent once all ${senders} enemies with this ID are defeated.`
            : 'Sent when this enemy is defeated. If several enemies have the same ID, it is sent after the last one.'}
        </Typography>
      </SendsTriggerSection>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 }}>
          <Typography sx={sectionLabelSx}>Boss</Typography>
          <Switch checked={enemy.isBoss ?? false} onChange={({ target }) => onUpdate(enemy.id, { isBoss: target.checked })} slotProps={{ input: { 'aria-label': 'Boss' } }} />
        </Box>
        <SoundChoiceField
          projectId={map.projectId} cue={enemy.isBoss ? 'bossMusic' : 'battleMusic'} label="Fight music" value={enemy.music} projectSounds={projectSounds}
          outer={enemy.isBoss ? undefined : { label: 'Map default', choice: fightMusic }} offLabel={KEEP_ROOM_MUSIC} silentText="none" onChange={(music) => onUpdate(enemy.id, { music })}
        />
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
          {enemy.isBoss
            ? 'Plays from the moment the player enters the room until this boss is defeated. Without fight music, the room music goes on.'
            : 'Plays while this enemy fights with the player. The music of a boss goes first. Without fight music, the room music goes on.'}
        </Typography>
      </Box>
      {enemyType && (
        <Button startIcon={<EditIcon sx={{ fontSize: 16 }} />} onClick={() => onEditType(enemyType.id)} sx={{ ...dialogSecondaryButtonSx, alignSelf: 'flex-start', mt: 1 }}>
          Edit enemy type
        </Button>
      )}
    </Box>
  )
}
