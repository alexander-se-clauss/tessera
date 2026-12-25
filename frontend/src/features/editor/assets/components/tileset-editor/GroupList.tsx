import AddIcon from '@mui/icons-material/Add'
import { Box, ButtonBase, IconButton, Tooltip, Typography } from '@mui/material'
import { createGroupDraft } from '../groupEdits'
import type { TilesetWorkspace } from '../useTilesetWorkspace'
import { sectionLabelSx } from './tilesetEditorStyles'

/** Chooses and adds the groups of the tileset. */
export function GroupList({ workspace }: { workspace: TilesetWorkspace }) {
  const { activeGroup, groups, isObjectTileset, tileset } = workspace

  const addGroup = () => {
    workspace.addGroup(createGroupDraft(crypto.randomUUID(), `Group ${groups.length + 1}`, isObjectTileset ? 'object' : 'floor', 1, 1))
  }

  return (
    <>
      {tileset ? (
        <>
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
