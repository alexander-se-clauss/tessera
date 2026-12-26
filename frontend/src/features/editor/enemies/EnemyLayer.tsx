import WarningIcon from '@mui/icons-material/WarningAmberRounded'
import { Box } from '@mui/material'
import { SpriteFrameCanvas } from '../components/actor-settings/SpriteFrameCanvas'
import type { EnemyObstacle } from '../model/enemies'
import { MAP_CELL_DISPLAY_SIZE } from '../model/mapConstants'
import type { EditorTab, PlacedEnemy } from '../model/types'
import type { EnemyLook } from './enemyLooks'
import { EnemyRange } from './EnemyRange'

type EnemyLayerProps = {
  enemies: PlacedEnemy[]
  looks: ReadonlyMap<string, EnemyLook>
  map: { width: number; height: number; tileWidth: number; tileHeight: number }
  activeTab: EditorTab
  selectedEnemyId: string | null
  obstacles: ReadonlyMap<string, EnemyObstacle>
}

/** The enemies above the cells of the map. The cells below handle the mouse. */
export function EnemyLayer({ enemies, looks, map, activeTab, selectedEnemyId, obstacles }: EnemyLayerProps) {
  const isActive = activeTab === 'enemies'
  const scale = MAP_CELL_DISPLAY_SIZE / map.tileWidth
  const selected = isActive ? enemies.find(({ id }) => id === selectedEnemyId) : undefined
  const selectedLook = selected && looks.get(selected.enemyTypeId)
  return (
    <Box
      data-testid="enemy-layer"
      sx={{ position: 'absolute', left: 0, top: 0, zIndex: 1, pointerEvents: 'none' }}
      style={{ opacity: isActive ? 1 : activeTab === 'background' ? 0.62 : 0.28 }}
    >
      {selected && selectedLook && <EnemyRange enemy={selected} look={selectedLook} map={map} />}
      {enemies.map(({ id, enemyTypeId, x, y, facing }) => {
        const look = looks.get(enemyTypeId)
        const frame = look?.frames[facing] ?? null
        const isSelected = id === selectedEnemyId
        return (
          <Box key={id} role="img" aria-label={`${look?.name ?? 'Unknown enemy'} at ${x}, ${y}`} sx={{ position: 'absolute' }} style={{ left: x * MAP_CELL_DISPLAY_SIZE, top: y * MAP_CELL_DISPLAY_SIZE }}>
            {/* The corner of the collision box is in the corner of the cell, as in the game. */}
            <Box sx={{ position: 'absolute' }} style={{ left: -(look?.collisionBox.offsetX ?? 0) * scale, top: -(look?.collisionBox.offsetY ?? 0) * scale }}>
              <SpriteFrameCanvas frame={frame} scale={scale} />
            </Box>
            {(isActive || !frame) && (
              <Box
                sx={{
                  position: 'absolute', width: MAP_CELL_DISPLAY_SIZE, height: MAP_CELL_DISPLAY_SIZE, boxSizing: 'border-box',
                  border: isSelected ? '2px solid #388bfd' : `1px ${frame ? 'solid' : 'dashed'} rgba(56,139,253,0.28)`,
                }}
              />
            )}
            {isActive && obstacles.has(id) && (
              <WarningIcon titleAccess="Cannot stand here" sx={{ position: 'absolute', left: MAP_CELL_DISPLAY_SIZE - 16, top: 2, fontSize: 14, color: 'warning.main' }} />
            )}
          </Box>
        )
      })}
    </Box>
  )
}
