import { useState } from 'react'
import { Box } from '@mui/material'
import { useAssignMapToGroupMutation } from '../api/editorApi'
import { useDialogAction } from '../hooks/useDialogAction'
import { placedMapsOf } from '../model/mapGroups'
import type { ProjectSounds } from '../model/soundCues'
import type { GameMap, MapGroup, Tileset } from '../model/types'
import { GroupDetailPanel } from './GroupDetailPanel'
import { GroupEditorCanvas } from './GroupEditorCanvas'

type GroupEditorProps = {
  group: MapGroup
  maps: GameMap[]
  tilesets: Tileset[]
  projectId: number
  projectSounds: ProjectSounds
  onOpenMap: (mapId: number) => void
}

export function GroupEditor({ group, maps, tilesets, projectId, projectSounds, onOpenMap }: GroupEditorProps) {
  const [selectedCell, select] = useState<{ col: number; row: number } | null>(null)
  const [moving, setMoving] = useState<number | null>(null)
  const [assign, { isLoading }] = useAssignMapToGroupMutation()
  const move = useDialogAction(selectedCell, 'Could not move the map.')

  function chooseCell(col: number, row: number) {
    if (isLoading) return
    if (moving === null) return select({ col, row })
    if (placedMapsOf(group, maps).some(map => map.gridCol === col && map.gridRow === row)) return
    void move.run(async () => {
      try {
        await assign({ mapId: moving, projectId, body: { mapGroupId: group.id, gridCol: col, gridRow: row } }).unwrap()
        select({ col, row })
      } finally {
        setMoving(null)
      }
    })
  }

  return (
    <>
      <Box sx={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        <GroupEditorCanvas group={group} maps={maps} tilesets={tilesets} selectedCell={selectedCell}
          moving={moving !== null} onSelectCell={chooseCell} />
      </Box>
      <GroupDetailPanel group={group} maps={maps} projectId={projectId} projectSounds={projectSounds}
        selectedCell={selectedCell} onOpenMap={onOpenMap} onCellDeselect={() => select(null)}
        moving={moving !== null} savingMove={isLoading} onMove={setMoving} moveError={move.error} />
    </>
  )
}
