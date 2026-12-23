import CloseIcon from '@mui/icons-material/Close'
import { Box, FormControl, IconButton, InputLabel, MenuItem, Select, TextField, Tooltip } from '@mui/material'
import type { TileType } from '../../../model/types'
import type { GroupDraft } from '../types'
import { inspectorFieldSx, inspectorSelectSx } from './tilesetEditorStyles'

export function GroupPropertiesPanel({
  activeGroup,
  onUpdateGroupDimension,
  onUpdateGroupTileType,
  onDeleteGroup,
}: {
  activeGroup: GroupDraft | null
  onUpdateGroupDimension: (groupId: string, key: 'width' | 'height', value: number) => void
  onUpdateGroupTileType: (groupId: string, tileType: TileType) => void
  onDeleteGroup: (groupId: string) => void
}) {
  if (!activeGroup) {
    return null
  }

  const isObjectsGroup = String(activeGroup.metadata.tileType) === 'object' || String(activeGroup.metadata.systemRole) === 'objects' || activeGroup.name === 'Objects'

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, width: '100%', minWidth: 0, maxWidth: '100%', overflowX: 'hidden' }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: isObjectsGroup ? '52px 52px 28px' : 'minmax(0, 1fr) 52px 52px 28px', alignItems: 'end', gap: 1, width: '100%', minWidth: 0 }}>
        {!isObjectsGroup ? (
          <FormControl variant="standard" size="small" fullWidth sx={{ minWidth: 0 }}>
            <InputLabel>Type</InputLabel>
            <Select
              value={String(activeGroup.metadata.tileType ?? 'floor')}
              label="Type"
              onChange={(event) => onUpdateGroupTileType(activeGroup.id, event.target.value as TileType)}
              sx={inspectorSelectSx}
            >
              <MenuItem value="floor">Floor</MenuItem>
              <MenuItem value="wall">Wall</MenuItem>
              <MenuItem value="water">Water</MenuItem>
            </Select>
          </FormControl>
        ) : null}
        <TextField
          label="W"
          variant="standard"
          size="small"
          type="number"
          value={Number(activeGroup.metadata.width ?? 1)}
          onChange={(event) => onUpdateGroupDimension(activeGroup.id, 'width', Math.max(1, Number(event.target.value || 1)))}
          sx={inspectorFieldSx}
        />
        <TextField
          label="H"
          variant="standard"
          size="small"
          type="number"
          value={Number(activeGroup.metadata.height ?? 1)}
          onChange={(event) => onUpdateGroupDimension(activeGroup.id, 'height', Math.max(1, Number(event.target.value || 1)))}
          sx={inspectorFieldSx}
        />
        {!isObjectsGroup ? <Tooltip title="Delete group">
          <IconButton
            onClick={() => onDeleteGroup(activeGroup.id)}
            sx={{
              p: 0,
              width: 24,
              height: 24,
              borderRadius: '999px',
              color: '#ff7b72',
              border: '1px solid rgba(232,75,74,0.28)',
              background: 'rgba(232,75,74,0.08)',
              '&:hover': {
                color: '#ffb4ae',
                background: 'rgba(232,75,74,0.14)',
                borderColor: 'rgba(232,75,74,0.38)',
              },
            }}
          >
            <CloseIcon sx={{ fontSize: 14 }} />
          </IconButton>
        </Tooltip> : <Box />}
      </Box>

    </Box>
  )
}
