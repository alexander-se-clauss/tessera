import AddIcon from '@mui/icons-material/Add'
import { Box, ButtonBase, FormControl, IconButton, InputLabel, MenuItem, Select, TextField, Tooltip, Typography } from '@mui/material'
import type { Tileset } from '../../../model/types'
import { createGroupDraft } from '../groupEdits'
import type { TilesetDetails } from '../useTilesetDetails'
import type { TilesetWorkspace } from '../useTilesetWorkspace'
import { inspectorFieldSx, inspectorSelectSx, sectionLabelSx } from './tilesetEditorStyles'

type TilesetPanelProps = {
  workspace: TilesetWorkspace
  details: TilesetDetails
  tilesets: Tileset[]
  onSelectTileset: (tilesetId: number | null) => void
}

/** Chooses the tileset and its group, and changes name and type of the tileset. */
export function TilesetPanel({ workspace, details, tilesets, onSelectTileset }: TilesetPanelProps) {
  const { activeGroup, groups, isObjectTileset, tileset } = workspace

  const addGroup = () => {
    workspace.addGroup(createGroupDraft(crypto.randomUUID(), `Group ${groups.length + 1}`, isObjectTileset ? 'object' : 'floor', 1, 1))
  }

  return (
    <>
      <FormControl variant="standard" size="small" fullWidth>
        <InputLabel shrink>Tileset</InputLabel>
        <Select
          value={tileset ? String(tileset.id) : ''}
          displayEmpty
          onChange={(event) => onSelectTileset(event.target.value === '' ? null : Number(event.target.value))}
          sx={inspectorSelectSx}
        >
          <MenuItem value="">Select tileset</MenuItem>
          {tilesets.map(({ id, name }) => <MenuItem key={id} value={String(id)}>{name}</MenuItem>)}
        </Select>
      </FormControl>
      {tileset ? (
        <>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 112px', gap: 1.5 }}>
            <TextField
              variant="standard"
              size="small"
              label="Tileset name"
              value={details.name}
              onChange={(event) => details.setName(event.target.value)}
              onBlur={details.saveName}
              sx={inspectorFieldSx}
            />
            <FormControl variant="standard" size="small">
              <InputLabel>Tileset type</InputLabel>
              <Select value={details.type} onChange={(event) => details.saveType(event.target.value)} sx={inspectorSelectSx}>
                <MenuItem value="background">Background</MenuItem>
                <MenuItem value="object">Object</MenuItem>
              </Select>
            </FormControl>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography sx={sectionLabelSx}>Groups</Typography>
            <Tooltip title="Add group">
              <IconButton size="small" onClick={addGroup} sx={{ color: '#5d9eff' }}>
                <AddIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
          </Box>
          <Box data-testid="groups" sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, minHeight: 0, overflowY: 'auto' }}>
            {groups.map((group) => {
              const isActive = group.id === activeGroup?.id
              return (
                <ButtonBase
                  key={group.id}
                  component="div"
                  aria-current={isActive}
                  onClick={() => workspace.selectGroup(group.id)}
                  sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    flexShrink: 0,
                    gap: 1,
                    px: 1.5,
                    py: 0.75,
                    borderRadius: '8px',
                    bgcolor: isActive ? 'rgba(93,158,255,0.12)' : 'transparent',
                    color: isActive ? '#d6dee8' : '#8f9baa',
                    '&:hover, &.Mui-focusVisible': { bgcolor: isActive ? 'rgba(93,158,255,0.16)' : 'rgba(255,255,255,0.045)' },
                  }}
                >
                  <Typography noWrap sx={{ fontSize: 13, minWidth: 0 }}>{group.name}</Typography>
                  <Typography sx={{ fontSize: 11, color: '#667383', flexShrink: 0 }}>
                    {Number(group.metadata.width ?? 1)}x{Number(group.metadata.height ?? 1)} · {group.tileRefs.length} tiles
                  </Typography>
                </ButtonBase>
              )
            })}
          </Box>
        </>
      ) : (
        <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Select a tileset to edit.</Typography>
      )}
    </>
  )
}
