import { useEffect, useRef, useState } from 'react'
import { editorTokens as tok } from '../../../app/theme'
import { Alert, Box, Button, Divider, IconButton, TextField, Tooltip, Typography } from '@mui/material'
import EditIcon from '@mui/icons-material/Edit'
import CheckIcon from '@mui/icons-material/Check'
import CloseIcon from '@mui/icons-material/Close'
import MapIcon from '@mui/icons-material/Map'
import RemoveCircleOutlineIcon from '@mui/icons-material/RemoveCircleOutlined'
import { GroupTypeIcon } from '../components/GroupTypeIcon'
import { gridSizeOf, placeableMaps, placedMapsOf, toMapGroupRequest, unplacedMapsOf } from '../model/mapGroups'
import type { GameMap, MapGroup } from '../model/types'
import { useAssignMapToGroupMutation, useDeleteMapGroupMutation, useUpdateMapGroupMutation } from '../api/editorApi'
import { useAppDispatch } from '../../../app/hooks'
import { useDialogAction } from '../hooks/useDialogAction'
import { setActiveGroupId } from '../model/editorSlice'
import { DeleteGroupDialog } from './DeleteGroupDialog'

type GroupDetailPanelProps = {
  group: MapGroup
  projectId: number
  maps: GameMap[]
  selectedCell: { col: number; row: number } | null
  onOpenMap: (mapId: number) => void
  onCellDeselect: () => void
}

export function GroupDetailPanel({ group, projectId, maps, selectedCell, onOpenMap, onCellDeselect }: GroupDetailPanelProps) {
  const dispatch = useAppDispatch()
  const [editingName, setEditingName] = useState(false)
  const [nameValue, setNameValue] = useState(group.name)
  const [colsValue, setColsValue] = useState(String(gridSizeOf(group).cols))
  const [rowsValue, setRowsValue] = useState(String(gridSizeOf(group).rows))
  const [gridDirty, setGridDirty] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const nameInputRef = useRef<HTMLInputElement>(null)

  const [renameGroup, { isLoading: isRenaming }] = useUpdateMapGroupMutation()
  const [resizeGroup, { isLoading: isResizing }] = useUpdateMapGroupMutation()
  const [deleteMapGroup, { isLoading: isDeleting }] = useDeleteMapGroupMutation()
  const [assignMapToGroup] = useAssignMapToGroupMutation()

  useEffect(() => {
    setNameValue(group.name)
    setColsValue(String(gridSizeOf(group).cols))
    setRowsValue(String(gridSizeOf(group).rows))
    setGridDirty(false)
    setEditingName(false)
  }, [group])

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
  const deleteAction = useDialogAction(deleteDialogOpen, 'Could not delete the group.')
  const cellAction = useDialogAction(selectedCell, isEmptyCell ? 'Could not place the map.' : 'Could not remove the map from the group.')

  const groupIcon = <GroupTypeIcon type={group.type} size={14} />

  const cancelRename = () => {
    setEditingName(false)
    setNameValue(group.name)
  }

  const saveName = async () => {
    if (isRenaming) return
    const trimmed = nameValue.trim()
    if (!trimmed || trimmed === group.name) {
      cancelRename()
      return
    }
    await renameAction.run(async () => {
      await renameGroup({
        groupId: group.id,
        projectId,
        body: toMapGroupRequest(group, { name: trimmed }),
      }).unwrap()
      setEditingName(false)
    })
  }

  const saveGridSize = async () => {
    const current = gridSizeOf(group)
    const cols = Math.max(1, Math.min(64, parseInt(colsValue) || current.cols))
    const rows = Math.max(1, Math.min(64, parseInt(rowsValue) || current.rows))
    setColsValue(String(cols))
    setRowsValue(String(rows))
    await resizeAction.run(async () => {
      await resizeGroup({
        groupId: group.id,
        projectId,
        body: toMapGroupRequest(group, { minCols: cols, minRows: rows }),
      }).unwrap()
      setGridDirty(false)
    })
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
        overflow: 'hidden',
        minHeight: 0,
        borderRadius: 0,
        background: tok.surface.panel,
        borderLeft: `1px solid ${tok.border.colorMid}`,
      }}
    >
      {/* Identity */}
      <Box sx={{ px: 2, pt: 1.5, pb: 1.25, flexShrink: 0 }}>
        {editingName ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            {groupIcon}
            <TextField
              inputRef={nameInputRef}
              value={nameValue}
              onChange={(e) => setNameValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void saveName()
                if (e.key === 'Escape') cancelRename()
              }}
              onBlur={() => void saveName()}
              size="small"
              variant="standard"
              sx={{ flex: 1, '& input': { fontSize: 14, fontWeight: 600 } }}
              slotProps={{ htmlInput: { maxLength: 120 } }}
            />
            <IconButton size="small" onMouseDown={(e) => e.preventDefault()} onClick={() => void saveName()}>
              <CheckIcon sx={{ fontSize: 14 }} />
            </IconButton>
            <IconButton size="small" onMouseDown={(e) => e.preventDefault()} onClick={cancelRename}>
              <CloseIcon sx={{ fontSize: 14 }} />
            </IconButton>
          </Box>
        ) : (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            {groupIcon}
            <Typography sx={{ fontSize: 14, fontWeight: 600, color: tok.text.primary, flex: 1 }} noWrap>
              {group.name}
            </Typography>
            <IconButton size="small" onClick={() => setEditingName(true)} sx={{ opacity: 0.5, '&:hover': { opacity: 1 } }}>
              <EditIcon sx={{ fontSize: 13 }} />
            </IconButton>
          </Box>
        )}
        <ActionError message={renameAction.error} />
      </Box>

      <Divider sx={{ borderColor: 'rgba(255,255,255,0.07)' }} />

      {/* Cell details */}
      <Box sx={{ flex: 1, overflow: 'auto', px: 2, py: 1.5, display: 'flex', flexDirection: 'column', gap: 0.85 }}>
        {selectedCell ? (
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
        <ActionError message={cellAction.error} />
      </Box>

      <Divider sx={{ borderColor: 'rgba(255,255,255,0.07)' }} />

      {/* Grid size */}
      <Box sx={{ px: 2, py: 1.5, flexShrink: 0 }}>
        <Typography sx={{ fontSize: 10, fontWeight: 700, color: '#9aa6b5', letterSpacing: '0.08em', textTransform: 'uppercase', mb: 1 }}>
          Grid Size
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Box sx={{ flex: 1 }}>
            <Typography sx={{ fontSize: 10, color: tok.text.muted, mb: 0.25 }}>Columns</Typography>
            <TextField
              value={colsValue}
              onChange={(e) => { setColsValue(e.target.value); setGridDirty(true) }}
              onKeyDown={(e) => { if (e.key === 'Enter') void saveGridSize() }}
              size="small"
              type="number"
              slotProps={{ htmlInput: { min: 1, max: 64 } }}
              sx={{ '& input': { fontSize: 13, py: 0.5 } }}
              fullWidth
            />
          </Box>
          <Box sx={{ flex: 1 }}>
            <Typography sx={{ fontSize: 10, color: tok.text.muted, mb: 0.25 }}>Rows</Typography>
            <TextField
              value={rowsValue}
              onChange={(e) => { setRowsValue(e.target.value); setGridDirty(true) }}
              onKeyDown={(e) => { if (e.key === 'Enter') void saveGridSize() }}
              size="small"
              type="number"
              slotProps={{ htmlInput: { min: 1, max: 64 } }}
              sx={{ '& input': { fontSize: 13, py: 0.5 } }}
              fullWidth
            />
          </Box>
        </Box>
        <Button
          size="small"
          variant="contained"
          disabled={!gridDirty || isResizing}
          onClick={() => void saveGridSize()}
          sx={{ mt: 1, fontSize: 12 }}
          fullWidth
        >
          {isResizing ? 'Saving…' : 'Apply'}
        </Button>
        <ActionError message={resizeAction.error} />
      </Box>

      <Divider sx={{ borderColor: 'rgba(255,255,255,0.07)' }} />

      {/* Danger zone */}
      <Box sx={{ px: 2, py: 1.5, flexShrink: 0 }}>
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
