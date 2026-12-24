import CloseIcon from '@mui/icons-material/Close'
import { Box, Checkbox, FormControl, FormControlLabel, IconButton, InputLabel, MenuItem, Select, TextField, Tooltip, Typography } from '@mui/material'
import { useState } from 'react'
import type { TileType } from '../../../model/types'
import type { GroupDraft } from '../types'
import type { TilesetWorkspace } from '../useTilesetWorkspace'
import { GroupSizeFields } from './GroupSizeFields'
import { inspectorFieldSx, inspectorSelectSx } from './tilesetEditorStyles'

/** Options of the selected group in the dialogs "Import tiles" and "Edit tileset". */
export function GroupForm({ workspace }: { workspace: TilesetWorkspace }) {
  const { activeGroup: group, isObjectTileset } = workspace
  if (!group) return null
  const tileType = String(group.metadata.tileType ?? 'floor')
  const isSolid = Boolean(group.metadata.solid ?? (tileType === 'wall' || tileType === 'object'))

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, minWidth: 0 }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1 }}>
        <GroupNameField key={group.id} group={group} onRename={(name) => workspace.renameGroup(group.id, name)} />
        <Tooltip title="Delete group">
          <IconButton onClick={() => workspace.deleteGroup(group.id)} sx={deleteButtonSx}>
            <CloseIcon sx={{ fontSize: 14 }} />
          </IconButton>
        </Tooltip>
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1 }}>
        {!isObjectTileset ? (
          <FormControl variant="standard" size="small" fullWidth sx={{ minWidth: 0 }}>
            <InputLabel>Type</InputLabel>
            <Select
              value={tileType}
              label="Type"
              onChange={(event) => workspace.updateGroupTileType(group.id, event.target.value as TileType)}
              sx={inspectorSelectSx}
            >
              <MenuItem value="floor">Floor</MenuItem>
              <MenuItem value="wall">Wall</MenuItem>
              <MenuItem value="water">Water</MenuItem>
              {/* Left over from a time when the tileset had the type "Object". */}
              {tileType === 'object' && <MenuItem value="object">Object</MenuItem>}
            </Select>
          </FormControl>
        ) : null}
        <GroupSizeFields
          key={group.id}
          width={Number(group.metadata.width ?? 1)}
          height={Number(group.metadata.height ?? 1)}
          onChange={(key, value) => workspace.updateGroupDimension(group.id, key, value)}
        />
      </Box>
      <FormControlLabel
        control={
          <Checkbox
            size="small"
            checked={isSolid}
            onChange={(event) => workspace.updateGroupSolid(group.id, event.target.checked)}
            sx={{ p: 0.5, color: 'rgba(220,230,245,0.36)', '&.Mui-checked': { color: '#5d9eff' } }}
          />
        }
        label={<Typography sx={{ fontSize: 12, color: 'rgba(220,230,245,0.62)' }}>Tiles are solid by default</Typography>}
        sx={{ mx: 0, gap: 0.25 }}
      />
    </Box>
  )
}

/** Saves every change, but never an empty name. Leaving the empty field shows the last name again. */
function GroupNameField({ group, onRename }: { group: GroupDraft; onRename: (name: string) => void }) {
  const [text, setText] = useState<string | null>(null)
  return (
    <TextField
      variant="standard"
      size="small"
      label="Name"
      fullWidth
      value={text ?? group.name}
      error={text !== null && !text.trim()}
      onChange={(event) => {
        setText(event.target.value)
        const name = event.target.value.trim()
        if (name && name !== group.name) onRename(name)
      }}
      onBlur={() => setText(null)}
      sx={inspectorFieldSx}
    />
  )
}

const deleteButtonSx = {
  p: 0,
  mb: 0.75,
  width: 24,
  height: 24,
  flexShrink: 0,
  borderRadius: '999px',
  color: '#ff7b72',
  border: '1px solid rgba(232,75,74,0.28)',
  background: 'rgba(232,75,74,0.08)',
  '&:hover': {
    color: '#ffb4ae',
    background: 'rgba(232,75,74,0.14)',
    borderColor: 'rgba(232,75,74,0.38)',
  },
}
