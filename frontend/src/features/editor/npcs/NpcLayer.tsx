import { Box } from '@mui/material'
import { SpriteFrameCanvas } from '../components/actor-settings/SpriteFrameCanvas'
import { MAP_CELL_DISPLAY_SIZE } from '../model/mapConstants'
import { npcFrameOffset } from '../model/npcs'
import type { EditorTab, PlacedNpc } from '../model/types'
import type { NpcLook } from './npcLooks'

type NpcLayerProps = {
  npcs: PlacedNpc[]
  looks: ReadonlyMap<number, NpcLook>
  map: { tileWidth: number; tileHeight: number }
  activeTab: EditorTab
  selectedNpcId: string | null
}

/** The NPCs above the cells of the map. The cells below handle the mouse. */
export function NpcLayer({ npcs, looks, map, activeTab, selectedNpcId }: NpcLayerProps) {
  const isActive = activeTab === 'npcs'
  const scale = MAP_CELL_DISPLAY_SIZE / map.tileWidth
  // Who stands further down is in front, as in the game.
  const sorted = [...npcs].sort((a, b) => a.y - b.y)
  return (
    <Box
      data-testid="npc-layer"
      sx={{ position: 'absolute', left: 0, top: 0, zIndex: 1, pointerEvents: 'none' }}
      style={{ opacity: isActive ? 1 : activeTab === 'background' ? 0.62 : 0.28 }}
    >
      {sorted.map(({ id, spriteId, x, y, facing }) => {
        const look = looks.get(spriteId)
        const frame = look?.frames[facing] ?? null
        const offset = frame && npcFrameOffset({ width: frame.srcW, height: frame.srcH }, map)
        return (
          <Box key={id} role="img" aria-label={`${look?.name ?? 'NPC without a sprite'} at ${x}, ${y}`} sx={{ position: 'absolute' }} style={{ left: x * MAP_CELL_DISPLAY_SIZE, top: y * MAP_CELL_DISPLAY_SIZE }}>
            {offset && (
              <Box sx={{ position: 'absolute' }} style={{ left: offset.x * scale, top: offset.y * scale }}>
                <SpriteFrameCanvas frame={frame} scale={scale} />
              </Box>
            )}
            {(isActive || !frame) && (
              <Box
                sx={{
                  position: 'absolute', width: MAP_CELL_DISPLAY_SIZE, height: MAP_CELL_DISPLAY_SIZE, boxSizing: 'border-box',
                  border: isActive && id === selectedNpcId ? '2px solid #388bfd' : `1px ${frame ? 'solid' : 'dashed'} rgba(56,139,253,0.28)`,
                }}
              />
            )}
          </Box>
        )
      })}
    </Box>
  )
}
