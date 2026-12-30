import AddIcon from '@mui/icons-material/Add'
import { Box, Button, ButtonBase, Typography } from '@mui/material'
import type { ExtractedTile } from '../../../model/types'
import { firstTileId } from '../groupEdits'
import { tileOverridesOf } from '../tileOverrideEdits'
import type { GroupDraft } from '../types'
import type { TilesetWorkspace } from '../useTilesetWorkspace'
import { TilePreviewImage } from './TilePreviewImage'
import { hintSx, sectionLabelSx } from './tilesetEditorStyles'

/** Chooses and adds the groups of the tileset. */
export function GroupList({ workspace, isSourceOpen }: { workspace: TilesetWorkspace; isSourceOpen: boolean }) {
  const { activeGroup, groups, tileset, tiles } = workspace
  if (!tileset) return <Typography sx={hintSx}>Select a tileset to edit.</Typography>

  return (
    <>
      <Typography sx={{ ...sectionLabelSx, flexShrink: 0, mb: 0.5 }}>Groups</Typography>
      {groups.length === 0 && (
        // An open source image tells the next step itself.
        <Typography sx={hintSx}>{isSourceOpen ? 'No groups yet.' : 'Tiles are arranged in groups. Create the first one, or select tiles in a source image.'}</Typography>
      )}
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
                flexShrink: 0,
                gap: 1.5,
                height: 34,
                pl: 0.75,
                pr: 1.5,
                borderRadius: '12px',
                border: '1px solid',
                borderColor: isActive ? 'rgba(93,158,255,0.28)' : 'rgba(255,255,255,0.035)',
                bgcolor: 'rgba(255,255,255,0.025)',
                ...(isActive && { backgroundImage: 'linear-gradient(90deg, rgba(93,158,255,0.20), rgba(93,158,255,0.08))' }),
                color: isActive ? 'rgba(240,245,255,0.92)' : 'rgba(220,230,245,0.72)',
                '&:hover, &.Mui-focusVisible': { bgcolor: 'rgba(255,255,255,0.055)' },
              }}
            >
              <GroupPicture group={group} tiles={tiles} tileWidth={tileset.tileWidth} tileHeight={tileset.tileHeight} />
              <Typography noWrap sx={{ flex: 1, fontSize: 13, minWidth: 0 }}>{group.name}</Typography>
              <Typography sx={{ fontSize: 11, color: 'rgba(220,230,245,0.45)', flexShrink: 0 }}>
                {Number(group.metadata.width ?? 1)}x{Number(group.metadata.height ?? 1)} · {group.tileRefs.length === 1 ? '1 tile' : `${group.tileRefs.length} tiles`}
              </Typography>
            </ButtonBase>
          )
        })}
      </Box>
      <Button startIcon={<AddIcon />} onClick={() => workspace.addGroup(workspace.createGroup(1, 1))} sx={newGroupSx}>New group</Button>
    </>
  )
}

/** The first tile of the group, to recognize it. */
function GroupPicture({ group, tiles, tileWidth, tileHeight }: { group: GroupDraft; tiles: ExtractedTile[]; tileWidth: number; tileHeight: number }) {
  const tile = tiles.find(({ id }) => id === firstTileId(group))
  const settings = tile && tileOverridesOf(group)[String(tile.id)]
  return (
    <Box sx={{ width: 24, height: 24, flexShrink: 0, borderRadius: '8px', overflow: 'hidden', bgcolor: 'rgba(255,255,255,0.035)' }}>
      {tile && (
        <TilePreviewImage
          tile={tile}
          tileWidth={tileWidth}
          tileHeight={tileHeight}
          size={24}
          blockedColors={settings?.blockedColors}
          deletedPixels={settings?.deletedPixels}
        />
      )}
    </Box>
  )
}

const newGroupSx = {
  alignSelf: 'flex-start',
  flexShrink: 0,
  height: 34,
  px: 1.25,
  borderRadius: '10px',
  fontSize: 13,
  fontWeight: 500,
  textTransform: 'none',
  color: '#5d9eff',
  '&:hover, &.Mui-focusVisible': { bgcolor: 'rgba(255,255,255,0.055)' },
}
