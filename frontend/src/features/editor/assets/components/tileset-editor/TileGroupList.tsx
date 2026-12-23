import AddIcon from '@mui/icons-material/Add'
import CloseIcon from '@mui/icons-material/Close'
import WidgetsIcon from '@mui/icons-material/Widgets'
import { Box, Button, IconButton, TextField, Tooltip, Typography } from '@mui/material'
import type { GroupDraft } from '../types'
import { capitalize } from './tilesetEditorLabels'
import { inspectorFieldSx, miniActionSx } from './tilesetEditorStyles'

export function TileGroupList({
  groups,
  activeGroupId,
  unassignedCount,
  newGroupName,
  isCreatingGroup,
  onSetIsCreatingGroup,
  onSetNewGroupName,
  onSetActiveGroupId,
  onAddGroup,
  onDeleteGroup,
}: {
  groups: GroupDraft[]
  activeGroupId: string | null
  unassignedCount: number
  newGroupName: string
  isCreatingGroup: boolean
  onSetIsCreatingGroup: (value: boolean) => void
  onSetNewGroupName: (value: string) => void
  onSetActiveGroupId: (groupId: string | null) => void
  onAddGroup: () => void
  onDeleteGroup: (groupId: string) => void
}) {
  return (
    <Box sx={{ minWidth: 0, height: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography sx={{ fontSize: 11, fontWeight: 650, color: 'rgba(220,230,245,0.42)', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
          Groups
        </Typography>
        <Tooltip title="Add group">
          <IconButton
            size="small"
            onClick={() => onSetIsCreatingGroup(!isCreatingGroup)}
            sx={{ color: '#8b949e', '&:hover': { color: '#e6edf3', background: 'rgba(255,255,255,0.04)' } }}
          >
            <AddIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Tooltip>
      </Box>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
        {groups.map((group) => {
          const tileCount = group.tileRefs.length
          const typeLabel = String(group.metadata.tileType ?? 'floor')
          const isObjectsGroup = String(group.metadata.systemRole) === 'objects' || group.name === 'Objects'
          return (
            <Box key={group.id} sx={groupRowSx(group.id === activeGroupId)}>
              <Box
                onClick={() => onSetActiveGroupId(group.id)}
                sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 1, minWidth: 0, cursor: 'pointer' }}
              >
                {isObjectsGroup ? (
                  <WidgetsIcon sx={{ fontSize: 15, color: '#5d9eff', flexShrink: 0 }} />
                ) : (
                  <Box sx={{ width: 8, height: 8, borderRadius: '999px', bgcolor: colorForType(typeLabel), flexShrink: 0 }} />
                )}
                <Typography sx={{ fontSize: 14, fontWeight: isObjectsGroup ? 650 : 500, color: isObjectsGroup ? '#b6d7ff' : group.id === activeGroupId ? '#e6edf3' : '#8b949e', minWidth: 0, flex: 1 }} noWrap>
                  {group.name}
                </Typography>
                <Typography sx={{ fontSize: 11, color: 'rgba(220,230,245,0.5)' }}>{capitalize(typeLabel)}</Typography>
                <Typography sx={{ fontSize: 12, color: '#6a737d' }}>{tileCount}</Typography>
              </Box>
              {!isObjectsGroup ? <Tooltip title="Delete group">
                <IconButton
                  size="small"
                  onClick={(event) => {
                    event.stopPropagation()
                    onDeleteGroup(group.id)
                  }}
                  sx={{ color: '#6a737d', '&:hover': { color: '#ff7b72', background: 'rgba(255,255,255,0.04)' } }}
                >
                  <CloseIcon sx={{ fontSize: 13 }} />
                </IconButton>
              </Tooltip> : null}
            </Box>
          )
        })}

        {isCreatingGroup ? (
          <Box sx={{ display: 'flex', gap: 1, px: 1.25, py: 0.5 }}>
            <TextField
              autoFocus
              placeholder="New group name"
              variant="standard"
              size="small"
              value={newGroupName}
              onChange={(event) => onSetNewGroupName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  onAddGroup()
                }
                if (event.key === 'Escape') {
                  onSetIsCreatingGroup(false)
                }
              }}
              sx={{ ...inspectorFieldSx, flex: 1 }}
            />
            <Button onClick={onAddGroup} sx={miniActionSx}>Add</Button>
          </Box>
        ) : null}
      </Box>

      <Box sx={{ mt: 'auto', display: 'flex', flexDirection: 'column', gap: 0.75, pt: 2 }}>
        <Box
          sx={groupRowSx(true)}
        >
          <Box sx={{ width: 8, height: 8, borderRadius: '999px', bgcolor: '#6a737d', flexShrink: 0 }} />
          <Typography sx={{ fontSize: 14, fontWeight: 500, color: '#e6edf3', flex: 1 }}>
            Unassigned
          </Typography>
          <Typography sx={{ fontSize: 12, color: '#6a737d' }}>{unassignedCount}</Typography>
        </Box>

      </Box>
    </Box>
  )
}

function colorForType(type: string) {
  if (type === 'wall') return '#ef9f27'
  if (type === 'water') return '#5d9eff'
  if (type === 'object') return '#c0dd97'
  return '#8b949e'
}

function groupRowSx(active: boolean) {
  return {
    display: 'flex',
    alignItems: 'center',
    gap: 1,
    px: 1.25,
    py: 0.875,
    borderRadius: '4px',
    background: active ? 'rgba(93,158,255,0.11)' : 'transparent',
    cursor: 'pointer',
    transition: 'background 100ms',
    '&:hover': {
      background: active ? 'rgba(93,158,255,0.15)' : 'rgba(255,255,255,0.04)',
    },
  } as const
}
