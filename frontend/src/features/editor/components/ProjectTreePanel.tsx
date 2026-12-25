import { Box, Button, IconButton, Tooltip, Typography } from '@mui/material'
import { editorTokens as tok } from '../../../app/theme'
import AddIcon from '@mui/icons-material/Add'
import MapIcon from '@mui/icons-material/Map'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import PublicIcon from '@mui/icons-material/Public'
import FolderOpenIcon from '@mui/icons-material/FolderOpen'
import CreateNewFolderIcon from '@mui/icons-material/CreateNewFolder'
import { useState } from 'react'
import type { ListState } from '../hooks/useEditorSession'
import { sortGroups, sortMaps } from '../model/mapGroups'
import type { GameMap, MapGroup, Project } from '../model/types'
import { dialogSecondaryButtonSx } from './dialogButtonStyles'
import { GroupTypeIcon } from './GroupTypeIcon'

/** "Sidebar Rows" in design_system.md */
const treeRowSx = (active: boolean) => ({
  display: 'flex',
  alignItems: 'center',
  px: 1,
  py: 0.75,
  mt: 0.5,
  borderRadius: '6px',
  cursor: 'pointer',
  background: active ? 'linear-gradient(90deg, rgba(93,158,255,0.20), rgba(93,158,255,0.08))' : 'rgba(255,255,255,0.025)',
  border: `1px solid ${active ? 'rgba(93,158,255,0.28)' : 'rgba(255,255,255,0.035)'}`,
  ...(active ? {} : { '&:hover': { background: 'rgba(255,255,255,0.045)' } }),
})

type ProjectTreePanelProps = {
  project: Project | null
  maps: GameMap[]
  mapListState: ListState
  onRetryLoadMaps: () => void
  mapGroups: MapGroup[]
  /** False until the groups are loaded: only then is it known whether there is an overworld. */
  canCreateGroup: boolean
  /** The last attempt to load the groups failed. */
  groupsFailed: boolean
  onRetryLoadGroups: () => void
  activeMapId: number | null
  activeGroupId: number | null
  onSelectMap: (mapId: number) => void
  onSelectGroup: (groupId: number) => void
  onAddMap: () => void
  onCreateGroup: () => void
  onAddMapToGroup: (groupId: number) => void
}

export function ProjectTreePanel({
  project,
  maps,
  mapListState,
  onRetryLoadMaps,
  mapGroups,
  canCreateGroup,
  groupsFailed,
  onRetryLoadGroups,
  activeMapId,
  activeGroupId,
  onSelectMap,
  onSelectGroup,
  onAddMap,
  onCreateGroup,
  onAddMapToGroup,
}: ProjectTreePanelProps) {
  const [collapsedGroups, setCollapsedGroups] = useState<Set<number>>(new Set())
  const [ungroupedExpanded, setUngroupedExpanded] = useState(true)

  const toggleGroup = (groupId: number) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(groupId)) {
        next.delete(groupId)
      } else {
        next.add(groupId)
      }
      return next
    })
  }

  // The list starts with the most recently changed map, so its order changes while editing.
  const sortedMaps = sortMaps(maps)
  const ungroupedMaps = sortedMaps.filter((m) => m.mapGroupId == null)
  const totalMaps = maps.length

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        minHeight: 0,
        borderRadius: 0,
        background: tok.surface.panel,
        borderRight: `1px solid ${tok.border.colorMid}`,
      }}
    >
      {project ? (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 2.25, pt: 2, pb: 1 }}>
          <Typography
            variant="overline"
            sx={{
              color: '#8f9baa',
              minWidth: 0,
              pr: 1,
            }}
            noWrap
          >
            {project.name}
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
            <Tooltip title="Add group">
              {/* A disabled button has no events for the tooltip. */}
              <span>
                <IconButton
                  aria-label="Add group"
                  disabled={!canCreateGroup}
                  size="small"
                  sx={{
                    p: 0.5,
                    borderRadius: 1,
                    color: '#8f9baa',
                    '&:hover': { background: 'rgba(255,255,255,0.045)', color: '#d6dee8' },
                  }}
                  onClick={onCreateGroup}
                >
                  <CreateNewFolderIcon sx={{ fontSize: 14 }} />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title="Add map">
              <IconButton
                size="small"
                sx={{
                  p: 0.5,
                  borderRadius: 1,
                  color: '#8f9baa',
                  '&:hover': { background: 'rgba(255,255,255,0.045)', color: '#d6dee8' },
                }}
                onClick={onAddMap}
              >
                <AddIcon sx={{ fontSize: 14 }} />
              </IconButton>
            </Tooltip>
          </Box>
        </Box>
      ) : null}

      <Box sx={{ flex: 1, px: 1.5, pb: 1.5, overflowY: 'auto', pt: project ? 0 : 1 }}>
        {project && groupsFailed ? (
          <TreeError title="Could not load the groups" text="Maps in a group are not shown. Check your connection and try again." onRetry={onRetryLoadGroups} />
        ) : null}
        {!project || mapListState === 'loading' ? (
          <Typography variant="body2" sx={noticeSx}>{project ? 'Loading maps…' : 'No data'}</Typography>
        ) : mapListState === 'failed' ? (
          <TreeError title="Could not load the maps" text="Check your connection and try again." onRetry={onRetryLoadMaps} />
        ) : mapGroups.length === 0 && maps.length === 0 && !groupsFailed ? (
          <Typography variant="body2" sx={noticeSx}>No maps yet</Typography>
        ) : (
          <>
            {sortGroups(mapGroups).map((group) => {
              const groupMaps = sortedMaps.filter((m) => m.mapGroupId === group.id)
              const isExpanded = !collapsedGroups.has(group.id)
              const isActiveGroup = activeGroupId === group.id
              return (
                <Box key={group.id}>
                  <GroupHeader
                    group={group}
                    mapCount={groupMaps.length}
                    expanded={isExpanded}
                    active={isActiveGroup}
                    onToggleExpand={() => toggleGroup(group.id)}
                    onOpenEditor={() => onSelectGroup(group.id)}
                    onAddMap={() => onAddMapToGroup(group.id)}
                  />
                  {isExpanded &&
                    groupMaps.map((map) => (
                      <MapTreeItem
                        key={map.id}
                        map={map}
                        selected={map.id === activeMapId}
                        indent={2.75}
                        onClick={() => onSelectMap(map.id)}
                      />
                  ))}
                  {isExpanded && groupMaps.length === 0 && (
                    <Typography variant="body2" sx={{ pl: 2.75, py: 0.5, color: 'rgba(220,230,245,0.28)' }}>
                      No maps
                    </Typography>
                  )}
                </Box>
              )
            })}

            {ungroupedMaps.length > 0 || (totalMaps === 0 && !groupsFailed) ? (
              <Box>
                <UngroupedHeader
                  count={ungroupedMaps.length}
                  expanded={ungroupedExpanded}
                  onToggle={() => setUngroupedExpanded((p) => !p)}
                />
                {ungroupedExpanded &&
                  ungroupedMaps.map((map) => (
                    <MapTreeItem
                      key={map.id}
                      map={map}
                      selected={map.id === activeMapId}
                      indent={2.75}
                      onClick={() => onSelectMap(map.id)}
                    />
                  ))}
              </Box>
            ) : null}
          </>
        )}
      </Box>
    </Box>
  )
}

const noticeSx = { px: 1.25, py: 1, color: '#667383' }

function TreeError({ title, text, onRetry }: { title: string; text: string; onRetry: () => void }) {
  return (
    <Box role="alert" sx={{ px: 1.25, py: 1 }}>
      <Typography variant="body2" sx={{ color: 'error.main' }}>{title}</Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>{text}</Typography>
      <Button size="small" onClick={onRetry} sx={dialogSecondaryButtonSx}>Try again</Button>
    </Box>
  )
}

function GroupHeader({
  group,
  mapCount,
  expanded,
  active,
  onToggleExpand,
  onOpenEditor,
  onAddMap,
}: {
  group: MapGroup
  mapCount: number
  expanded: boolean
  active: boolean
  onToggleExpand: () => void
  onOpenEditor: () => void
  onAddMap: () => void
}) {
  return (
    <Box
      sx={{ ...treeRowSx(active), gap: 0.5 }}
    >
      <Box
        onClick={onToggleExpand}
        sx={{ display: 'flex', alignItems: 'center', flexShrink: 0, color: '#667383' }}
      >
        {expanded ? <KeyboardArrowDownIcon sx={{ fontSize: 14 }} /> : <ChevronRightIcon sx={{ fontSize: 14 }} />}
      </Box>
      <GroupTypeIcon type={group.type} size={12} />
      <Typography
        variant="body2"
        onClick={onOpenEditor}
        sx={{
          flex: 1,
          minWidth: 0,
          color: active ? 'text.primary' : 'text.secondary',
        }}
        noWrap
      >
        {group.name}
      </Typography>
      {group.isOverworld && (
        <Tooltip title="Overworld">
          <PublicIcon sx={{ fontSize: 10, color: '#4d9cff', flexShrink: 0, opacity: 0.85 }} />
        </Tooltip>
      )}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, ml: 'auto', flexShrink: 0 }}>
        <Typography variant="body2" sx={{ color: '#667383', px: 0.5 }}>{mapCount}</Typography>
        <Tooltip title="Add map to group">
          <IconButton
            size="small"
            sx={{
              p: 0.25,
              borderRadius: 1,
              color: '#667383',
              '&:hover': { color: '#d6dee8', background: 'rgba(255,255,255,0.06)' },
            }}
            onClick={(e) => { e.stopPropagation(); onAddMap() }}
          >
            <AddIcon sx={{ fontSize: 12 }} />
          </IconButton>
        </Tooltip>
      </Box>
    </Box>
  )
}

function UngroupedHeader({
  count,
  expanded,
  onToggle,
}: {
  count: number
  expanded: boolean
  onToggle: () => void
}) {
  return (
    <Box
      onClick={onToggle}
      sx={{ ...treeRowSx(false), gap: 0.5 }}
    >
      {expanded ? (
        <KeyboardArrowDownIcon sx={{ fontSize: 14, color: '#667383', flexShrink: 0 }} />
      ) : (
        <ChevronRightIcon sx={{ fontSize: 14, color: '#667383', flexShrink: 0 }} />
      )}
      <FolderOpenIcon sx={{ fontSize: 12, color: '#667383', flexShrink: 0 }} />
      <Typography variant="body2" sx={{ flex: 1, minWidth: 0, color: '#8f9baa' }} noWrap>
        Ungrouped
      </Typography>
      <Typography variant="body2" sx={{ color: '#667383', px: 0.5 }}>{count}</Typography>
    </Box>
  )
}

function MapTreeItem({
  map,
  selected,
  indent,
  onClick,
}: {
  map: GameMap
  selected: boolean
  indent: number
  onClick: () => void
}) {
  return (
    <Box
      onClick={onClick}
      sx={{
        ...treeRowSx(selected),
        gap: 0.75,
        pl: indent,
        color: selected ? 'text.primary' : 'text.secondary',
      }}
    >
      <MapIcon sx={{ fontSize: 12, opacity: 0.6, flexShrink: 0 }} />
      <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }} noWrap>
        {map.name}
      </Typography>
    </Box>
  )
}
