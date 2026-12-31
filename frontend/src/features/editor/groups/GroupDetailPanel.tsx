import { useEffect, useRef, useState } from 'react'
import { editorTokens as tok } from '../../../app/theme'
import { Alert, Box, Button, IconButton, TextField, Tooltip, Typography } from '@mui/material'
import EditIcon from '@mui/icons-material/Edit'
import CheckIcon from '@mui/icons-material/Check'
import CloseIcon from '@mui/icons-material/Close'
import MapIcon from '@mui/icons-material/Map'
import RemoveCircleOutlineIcon from '@mui/icons-material/RemoveCircleOutlined'
import { GroupTypeIcon } from '../components/GroupTypeIcon'
import { InspectorAccordion } from '../components/InspectorAccordion'
import { gridSizeOf, placeableMaps, placedMapsOf, unplacedMapsOf } from '../model/mapGroups'
import type { GameMap, MapGroup } from '../model/types'
import { SoundChoiceField } from '../audio'
import type { ProjectSounds, SoundChoice } from '../model/soundCues'
import { useDeleteMapGroupMutation, useUpdateGroupMusicMutation } from '../api/editorApi'
import { useAssignMapToGroupMutation } from '../maps'
import { useAppDispatch } from '../../../app/hooks'
import { useDialogAction } from '../hooks/useDialogAction'
import { setActiveGroupId } from '../model/editorSlice'
import { DeleteGroupDialog } from './DeleteGroupDialog'
import { useMapGroupChanges } from './useMapGroupChanges'

type GroupDetailPanelProps = {
  group: MapGroup
  projectId: number
  projectSounds: ProjectSounds
  maps: GameMap[]
  selectedCell: { col: number; row: number } | null
  onOpenMap: (mapId: number) => void
  moving: boolean
  savingMove: boolean
  onMove: (id: number | null) => void
  moveError: string | null
  onCellDeselect: () => void
}

export function GroupDetailPanel({ group: loadedGroup, projectId, projectSounds, maps, selectedCell, onOpenMap, onCellDeselect, moving, savingMove, onMove, moveError }: GroupDetailPanelProps) {
  const dispatch = useAppDispatch()
  const { savedGroup: group, save } = useMapGroupChanges(loadedGroup, projectId)
  const gridSize = gridSizeOf(group)
  // Typed values that are not saved yet. Null shows the saved value.
  const [nameDraft, setNameDraft] = useState<string | null>(null)
  const [colsDraft, setColsDraft] = useState<string | null>(null)
  const [rowsDraft, setRowsDraft] = useState<string | null>(null)
  const [isRenaming, setIsRenaming] = useState(false)
  const [isResizing, setIsResizing] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const editingName = nameDraft !== null
  const gridDirty = colsDraft !== null || rowsDraft !== null
  const nameInputRef = useRef<HTMLInputElement>(null)

  const [deleteMapGroup, { isLoading: isDeleting }] = useDeleteMapGroupMutation()
  const [assignMapToGroup] = useAssignMapToGroupMutation()
  const [updateGroupMusic] = useUpdateGroupMusicMutation()

  useEffect(() => {
    if (editingName) nameInputRef.current?.focus()
  }, [editingName])

  const availableMaps = placeableMaps(group, maps)
  const selectedMap = selectedCell
    ? placedMapsOf(group, maps).find((m) => m.gridCol === selectedCell.col && m.gridRow === selectedCell.row) ?? null
    : null

  const isEmptyCell = selectedCell !== null && !selectedMap
  // An empty cell already offers these maps for placing.
  const listedMaps = isEmptyCell ? [] : unplacedMapsOf(group, maps)

  const renameAction = useDialogAction(editingName, 'Could not rename the group.')
  const resizeAction = useDialogAction(group.id, 'Could not save the grid size.')
  const musicAction = useDialogAction(group.id, 'Could not save the music.')
  const deleteAction = useDialogAction(deleteDialogOpen, 'Could not delete the group.')
  const cellAction = useDialogAction(selectedCell, isEmptyCell ? 'Could not place the map.' : 'Could not remove the map from the group.')

  const groupIcon = <GroupTypeIcon type={group.type} size={14} />

  const saveName = async () => {
    if (isRenaming || nameDraft === null) return
    const name = nameDraft.trim()
    if (!name || name === group.name) {
      setNameDraft(null)
      return
    }
    setIsRenaming(true)
    await renameAction.run(async () => {
      await save({ name })
      setNameDraft(null)
    })
    setIsRenaming(false)
  }

  const canApplyGridSize = gridDirty && !isResizing
  const saveGridSize = async () => {
    if (!canApplyGridSize) return
    const minCols = Math.max(1, Math.min(64, parseInt(colsDraft ?? '') || gridSize.cols))
    const minRows = Math.max(1, Math.min(64, parseInt(rowsDraft ?? '') || gridSize.rows))
    setColsDraft(String(minCols))
    setRowsDraft(String(minRows))
    setIsResizing(true)
    await resizeAction.run(async () => {
      await save({ minCols, minRows })
      // Keep what was typed in the meantime.
      setColsDraft((draft) => (draft === String(minCols) ? null : draft))
      setRowsDraft((draft) => (draft === String(minRows) ? null : draft))
    })
    setIsResizing(false)
  }

  const handleAssignMap = async (mapId: number) => {
    if (!selectedCell) return
    await cellAction.run(async () => {
      await assignMapToGroup({
        mapId,
        projectId,
        body: { mapGroupId: group.id, gridCol: selectedCell.col, gridRow: selectedCell.row },
      }).unwrap()
    })
  }

  const handleRemoveMap = async (mapId: number) => {
    await cellAction.run(async () => {
      await assignMapToGroup({
        mapId,
        projectId,
        body: { mapGroupId: null, gridCol: null, gridRow: null },
      }).unwrap()
      if (mapId === selectedMap?.id) onCellDeselect()
    })
  }

  const saveMusic = (music: SoundChoice | null) => musicAction.run(async () => {
    await updateGroupMusic({ groupId: group.id, projectId, music }).unwrap()
  })

  const handleDelete = async () => {
    await deleteAction.run(async () => {
      await deleteMapGroup({ groupId: group.id, projectId }).unwrap()
      dispatch(setActiveGroupId(null))
    })
  }

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        overflowY: 'auto',
        flex: 1,
        minHeight: 0,
      }}
    >
      <InspectorAccordion label="Group Properties" defaultExpanded>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Box>
            {editingName ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                {groupIcon}
                <TextField
                  inputRef={nameInputRef}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void saveName()
                    if (e.key === 'Escape') setNameDraft(null)
                  }}
                  onBlur={() => void saveName()}
                  sx={{ flex: 1 }}
                  slotProps={{ htmlInput: { maxLength: 120 } }}
                />
                <Tooltip title="Save name (Enter)" describeChild>
                  <IconButton aria-label="Save name" size="small" onMouseDown={(e) => e.preventDefault()} onClick={() => void saveName()}>
                    <CheckIcon sx={{ fontSize: 14 }} />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Cancel (Esc)" describeChild>
                  <IconButton aria-label="Cancel" size="small" onMouseDown={(e) => e.preventDefault()} onClick={() => setNameDraft(null)}>
                    <CloseIcon sx={{ fontSize: 14 }} />
                  </IconButton>
                </Tooltip>
              </Box>
            ) : (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                {groupIcon}
                <Typography sx={{ fontSize: 14, fontWeight: 600, color: tok.text.primary, flex: 1 }} noWrap>
                  {group.name}
                </Typography>
                <IconButton aria-label="Rename group" size="small" onClick={() => setNameDraft(group.name)} sx={{ opacity: 0.5, '&:hover': { opacity: 1 } }}>
                  <EditIcon sx={{ fontSize: 13 }} />
                </IconButton>
              </Box>
            )}
            <ActionError message={renameAction.error} />
          </Box>
          <Box>
            <SoundChoiceField projectId={projectId} cue="areaMusic" label="Music" value={group.music} projectSounds={projectSounds} onChange={(music) => void saveMusic(music)} />
            <ActionError message={musicAction.error} />
          </Box>
          <Box>
            <Typography sx={{ fontSize: 10, fontWeight: 700, color: '#9aa6b5', letterSpacing: '0.08em', textTransform: 'uppercase', mb: 1 }}>
              Grid Size
            </Typography>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Box sx={{ flex: 1 }}>
                <TextField
                  label="Columns"
                  value={colsDraft ?? String(gridSize.cols)}
                  onChange={(e) => setColsDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') void saveGridSize() }}
                  type="number"
                  slotProps={{ htmlInput: { min: 1, max: 64 } }}
                  fullWidth
                />
              </Box>
              <Box sx={{ flex: 1 }}>
                <TextField
                  label="Rows"
                  value={rowsDraft ?? String(gridSize.rows)}
                  onChange={(e) => setRowsDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') void saveGridSize() }}
                  type="number"
                  slotProps={{ htmlInput: { min: 1, max: 64 } }}
                  fullWidth
                />
              </Box>
            </Box>
            <Tooltip title={canApplyGridSize ? 'Apply (Enter)' : ''} describeChild>
              <Button
                size="small"
                variant="contained"
                disabled={!canApplyGridSize}
                onClick={() => void saveGridSize()}
                sx={{ mt: 1, fontSize: 12 }}
                fullWidth
              >
                {isResizing ? 'Saving…' : 'Apply'}
              </Button>
            </Tooltip>
            <ActionError message={resizeAction.error} />
          </Box>
        </Box>
      </InspectorAccordion>

      {/* Cell details */}
      <Box sx={{ flex: '1 0 auto', px: 2.5, py: 1.5, display: 'flex', flexDirection: 'column', gap: 0.85 }}>
        {moving ? (
          <>
            <Typography sx={{ fontSize: 12, color: tok.text.muted }}>
              {savingMove ? 'Moving map…' : 'Choose an empty cell.'}
            </Typography>
            <Button size="small" variant="outlined" disabled={savingMove} onClick={() => onMove(null)}>Cancel</Button>
          </>
        ) : selectedCell ? (
          selectedMap ? (
            <>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <MapIcon sx={{ fontSize: 14, color: tok.text.accent, flexShrink: 0 }} />
                <Typography sx={{ fontSize: 13, fontWeight: 600, color: tok.text.primary, minWidth: 0 }} noWrap>
                  {selectedMap.name}
                </Typography>
              </Box>
              <Typography sx={{ fontSize: 12, color: tok.text.muted }}>
                {selectedMap.width}×{selectedMap.height} tiles · {selectedMap.tileWidth}×{selectedMap.tileHeight}px
              </Typography>
              <Button size="small" variant="contained" onClick={() => onOpenMap(selectedMap.id)} sx={{ fontSize: 12 }}>
                Open map
              </Button>
              <Button size="small" variant="outlined" onClick={() => onMove(selectedMap.id)} sx={{ fontSize: 12 }}>
                Move map
              </Button>
              <Button size="small" color="error" variant="outlined" onClick={() => void handleRemoveMap(selectedMap.id)} sx={{ fontSize: 12 }}>
                Remove from group
              </Button>
            </>
          ) : (
            <>
              <Typography sx={{ fontSize: 12, color: tok.text.muted }}>
                Empty cell — place a map here:
              </Typography>
              {availableMaps.length === 0 ? (
                <Typography sx={{ fontSize: 12, color: tok.text.faint }}>No unplaced maps available.</Typography>
              ) : (
                availableMaps.map((m) => (
                  <Button
                    key={m.id}
                    size="small"
                    variant="outlined"
                    onClick={() => void handleAssignMap(m.id)}
                    sx={{ fontSize: 12, justifyContent: 'flex-start', textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  >
                    {m.name}
                  </Button>
                ))
              )}
            </>
          )
        ) : (
          <Typography sx={{ fontSize: 12, color: tok.text.faint }}>
            Click a cell to see details.
          </Typography>
        )}
        {listedMaps.length > 0 && (
          <Box sx={{ mt: 1.5 }}>
            <Typography sx={{ fontSize: 10, fontWeight: 700, color: '#9aa6b5', letterSpacing: '0.08em', textTransform: 'uppercase', mb: 0.5 }}>
              Not placed
            </Typography>
            <Typography sx={{ fontSize: 12, color: tok.text.muted, mb: 0.5 }}>
              Select an empty cell to place a map.
            </Typography>
            {listedMaps.map((m) => (
              <Box key={m.id} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <MapIcon sx={{ fontSize: 14, color: tok.text.muted, flexShrink: 0 }} />
                <Typography sx={{ fontSize: 13, color: tok.text.primary, flex: 1, minWidth: 0 }} noWrap>
                  {m.name}
                </Typography>
                <Tooltip title="Remove from group">
                  <IconButton
                    size="small"
                    aria-label={`Remove "${m.name}" from group`}
                    onClick={() => void handleRemoveMap(m.id)}
                    sx={{ opacity: 0.5, '&:hover': { opacity: 1 } }}
                  >
                    <RemoveCircleOutlineIcon sx={{ fontSize: 14 }} />
                  </IconButton>
                </Tooltip>
              </Box>
            ))}
          </Box>
        )}
        <ActionError message={cellAction.error ?? moveError} />
      </Box>

      {/* Danger zone */}
      <Box sx={{ px: 2.5, py: 1.5, flexShrink: 0 }}>
        <Button size="small" color="error" variant="outlined" fullWidth onClick={() => setDeleteDialogOpen(true)} sx={{ fontSize: 12 }}>
          Delete group
        </Button>
      </Box>

      <DeleteGroupDialog
        open={deleteDialogOpen}
        error={deleteAction.error}
        isDeleting={isDeleting}
        group={group}
        maps={maps}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteDialogOpen(false)}
      />
    </Box>
  )
}

function ActionError({ message }: { message: string | null }) {
  return message ? <Alert severity="error" sx={{ mt: 1, fontSize: 12 }}>{message}</Alert> : null
}
