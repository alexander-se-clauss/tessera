import EditIcon from '@mui/icons-material/Edit'
import { Box, Button, MenuItem, Typography } from '@mui/material'
import { SettingRow, SettingSelect, WholeNumberField } from '../components/actor-settings/SettingFields'
import { dialogSecondaryButtonSx } from '../components/dialogButtonStyles'
import type { EnemyObstacle } from '../model/enemies'
import type { EnemyType, GameMap, PlacedEnemy } from '../model/types'
import { DirectionPicker } from '../sprites/components/DirectionPicker'

const OBSTACLE_TEXT: Record<EnemyObstacle, string> = {
  solid: 'This enemy stands in something solid. Move it to a free place.',
  border: 'The collision box of this enemy reaches over the border of the map.',
}

type EnemyInstanceEditorProps = {
  enemy: PlacedEnemy
  enemyTypes: EnemyType[]
  map: Pick<GameMap, 'width' | 'height'>
  obstacle: EnemyObstacle | null
  onUpdate: (enemyId: string, changes: Partial<Omit<PlacedEnemy, 'id'>>) => void
  onEditType: (enemyTypeId: string) => void
}

/** Edits an enemy on the map. All other settings belong to its type. */
export function EnemyInstanceEditor({ enemy, enemyTypes, map, obstacle, onUpdate, onEditType }: EnemyInstanceEditorProps) {
  const enemyType = enemyTypes.find(({ id }) => id === enemy.enemyTypeId)
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {obstacle && <Typography role="status" sx={{ fontSize: 12, lineHeight: 1.5, color: 'warning.main' }}>{OBSTACLE_TEXT[obstacle]}</Typography>}
      <SettingRow label="Type">
        <SettingSelect
          label="Enemy type" value={enemyType?.id ?? ''} error={!enemyType} renderValue={() => enemyType?.name ?? 'Choose an enemy'}
          onChange={(enemyTypeId) => onUpdate(enemy.id, { enemyTypeId })}
        >
          {enemyTypes.map(({ id, name }) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
        </SettingSelect>
      </SettingRow>
      <SettingRow label="Position" columns="1fr 1fr">
        <WholeNumberField label="Column" shortLabel="X" value={enemy.x} min={0} max={map.width - 1} onChange={(x) => onUpdate(enemy.id, { x })} />
        <WholeNumberField label="Row" shortLabel="Y" value={enemy.y} min={0} max={map.height - 1} onChange={(y) => onUpdate(enemy.id, { y })} />
      </SettingRow>
      <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Start direction</Typography>
      <DirectionPicker selected={enemy.facing} onSelect={(facing) => onUpdate(enemy.id, { facing })} status={() => 'ready'} />
      {enemyType && (
        <Button startIcon={<EditIcon sx={{ fontSize: 16 }} />} onClick={() => onEditType(enemyType.id)} sx={{ ...dialogSecondaryButtonSx, alignSelf: 'flex-start', mt: 1 }}>
          Edit enemy type
        </Button>
      )}
    </Box>
  )
}
