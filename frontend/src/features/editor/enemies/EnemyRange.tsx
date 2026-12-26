import { MAP_CELL_DISPLAY_SIZE } from '../model/mapConstants'
import type { PlacedEnemy } from '../model/types'
import type { EnemyLook } from './enemyLooks'

type EnemyRangeProps = {
  enemy: PlacedEnemy
  look: EnemyLook
  map: { width: number; height: number; tileWidth: number; tileHeight: number }
}

/** Where the enemy notices the player at its start, and the dashed range where it gives up. */
export function EnemyRange({ enemy, look: { senses, collisionBox }, map }: EnemyRangeProps) {
  if (!senses) return null
  const cx = (enemy.x + collisionBox.width / 2 / map.tileWidth) * MAP_CELL_DISPLAY_SIZE
  const cy = (enemy.y + collisionBox.height / 2 / map.tileHeight) * MAP_CELL_DISPLAY_SIZE
  const circle = { cx, cy, stroke: '#d2a8ff', strokeWidth: 1.5 }
  return (
    <svg data-testid="enemy-range" aria-hidden width={map.width * MAP_CELL_DISPLAY_SIZE} height={map.height * MAP_CELL_DISPLAY_SIZE} style={{ position: 'absolute', left: 0, top: 0 }}>
      <circle {...circle} r={senses.range * MAP_CELL_DISPLAY_SIZE} fill="rgba(210,168,255,0.08)" />
      {senses.giveUpRange > senses.range && <circle {...circle} r={senses.giveUpRange * MAP_CELL_DISPLAY_SIZE} fill="none" strokeDasharray="4 4" />}
    </svg>
  )
}
