import DeleteIcon from '@mui/icons-material/DeleteOutlined'
import { Box, Button, Checkbox, FormControlLabel, MenuItem, TextField, Typography } from '@mui/material'
import { useState } from 'react'
import type { TileType } from '../../../model/types'
import type { GroupDraft } from '../types'
import type { TilesetWorkspace } from '../useTilesetWorkspace'
import { GroupSizeFields } from './GroupSizeFields'
import { sectionLabelSx } from './tilesetEditorStyles'

/** Options of the selected group in the tileset dialog. */
export function GroupForm({ workspace, isSourceOpen }: { workspace: TilesetWorkspace; isSourceOpen: boolean }) {
  const { activeGroup: group, isObjectTileset } = workspace
  if (!group) return null
  const tileType = String(group.metadata.tileType ?? 'floor')
  const isSolid = Boolean(group.metadata.solid ?? (tileType === 'wall' || tileType === 'object'))

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, minWidth: 0 }}>
      <Typography sx={sectionLabelSx}>Group settings</Typography>
      <GroupNameField key={group.id} group={group} onRename={(name) => workspace.renameGroup(group.id, name)} />
      <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1 }}>
        {!isObjectTileset ? (
          <TextField
            select label="Type" fullWidth sx={{ minWidth: 0 }}
            value={tileType}
            onChange={(event) => workspace.updateGroupTileType(group.id, event.target.value as TileType)}
          >
            <MenuItem value="floor">Floor</MenuItem>
            <MenuItem value="wall">Wall</MenuItem>
            <MenuItem value="water">Water</MenuItem>
            {/* Left over from a time when the tileset had the type "Object". */}
            {tileType === 'object' && <MenuItem value="object">Object</MenuItem>}
          </TextField>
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
            checked={isSolid}
            onChange={(event) => workspace.updateGroupSolid(group.id, event.target.checked)}
          />
        }
        label="Tiles are solid by default"
      />
      {/* An empty group or an open source image has another next step. */}
      {group.tileRefs.length > 0 && !isSourceOpen && (
        <Typography sx={{ mt: 1, fontSize: 12, lineHeight: 1.5, color: 'rgba(220,230,245,0.45)' }}>
          Select a tile of the group to edit it.
        </Typography>
      )}
      <Button startIcon={<DeleteIcon />} onClick={() => workspace.deleteGroup(group.id)} sx={deleteButtonSx}>Delete group</Button>
    </Box>
  )
}

/** Saves every change, but never an empty name. Leaving the empty field shows the last name again. */
function GroupNameField({ group, onRename }: { group: GroupDraft; onRename: (name: string) => void }) {
  const [text, setText] = useState<string | null>(null)
  return (
    <TextField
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
    />
  )
}

const deleteButtonSx = {
  alignSelf: 'flex-start',
  ml: -1,
  px: 1,
  height: 34,
  borderRadius: '10px',
  fontSize: 13,
  fontWeight: 500,
  textTransform: 'none',
  color: 'rgba(220,230,245,0.45)',
  '&:hover, &.Mui-focusVisible': { color: '#ff7b72', bgcolor: 'rgba(255,255,255,0.035)' },
}
