import { Box, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { SettingRow, WholeNumberField } from '../components/actor-settings/SettingFields'
import { selectableSprites } from '../components/actor-settings/spriteOptions'
import { SpriteSelectControl } from '../components/actor-settings/SpriteSelectControl'
import type { GameMap, PlacedNpc } from '../model/types'
import { DirectionPicker } from '../sprites/components/DirectionPicker'
import type { NpcLook } from './npcLooks'
import type { NpcEditing } from './types'

type NpcInstanceEditorProps = {
  npc: PlacedNpc
  looks: ReadonlyMap<number, NpcLook>
  map: Pick<GameMap, 'width' | 'height'>
  onUpdate: NpcEditing['onUpdate']
  /** What the NPC says. */
  children?: ReactNode
}

/** Edits one NPC on the map. Others with the same sprite stay as they are. */
export function NpcInstanceEditor({ npc, looks, map, onUpdate, children }: NpcInstanceEditorProps) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <SpriteSelectControl
        label="NPC sprite" id="npc-sprite" sprites={selectableSprites([...looks.values()], 'character', npc.spriteId)} value={npc.spriteId}
        onChange={(spriteId) => { if (spriteId !== '') onUpdate(npc.id, { spriteId }) }}
      />
      <SettingRow label="Position" columns="1fr 1fr">
        <WholeNumberField label="Column" shortLabel="X" value={npc.x} min={0} max={map.width - 1} onChange={(x) => onUpdate(npc.id, { x })} />
        <WholeNumberField label="Row" shortLabel="Y" value={npc.y} min={0} max={map.height - 1} onChange={(y) => onUpdate(npc.id, { y })} />
      </SettingRow>
      <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Direction</Typography>
      <DirectionPicker selected={npc.facing} onSelect={(facing) => onUpdate(npc.id, { facing })} status={() => 'ready'} />
      {children && <Box sx={{ mt: 1 }}>{children}</Box>}
    </Box>
  )
}
