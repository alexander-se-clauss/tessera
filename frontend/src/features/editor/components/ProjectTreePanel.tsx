import { Box, Button, IconButton, Tooltip, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import MapIcon from '@mui/icons-material/Map'
import PublicIcon from '@mui/icons-material/Public'
import CreateNewFolderIcon from '@mui/icons-material/CreateNewFolder'
import { useState } from 'react'
import { TreeBranch, TreeRow } from './TreeRow'
import type { ListState } from '../hooks/useEditorSession'
import { sortGroups, sortMaps } from '../model/mapGroups'
import type { StoryPhase } from '../model/story'
import type { GameMap, MapGroup, Project } from '../model/types'
import { dialogSecondaryButtonSx } from './dialogButtonStyles'
import { GroupTypeIcon } from './GroupTypeIcon'
import { PhasePicker } from './PhasePicker'

/** The distance shows where a group ends. */
const treeSectionSx = { '& + &': { mt: 2 } }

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
  /** The named phases of the story. Without one, there is nothing to choose. */
  storyPhases: StoryPhase[]
  /** Null for the built-in phase. */
  phaseId: string | null
  onSelectPhase: (phaseId: string | null) => void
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
  storyPhases,
  phaseId,
  onSelectPhase,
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
        flex: 1,
        minHeight: 0,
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

      {project && storyPhases.length > 0 ? <PhasePicker phases={storyPhases} phaseId={phaseId} onSelect={onSelectPhase} /> : null}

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
                <Box key={group.id} sx={treeSectionSx}>
                  <GroupHeader
                    group={group}
                    mapCount={groupMaps.length}
                    expanded={isExpanded}
                    active={isActiveGroup}
                    onToggleExpand={() => toggleGroup(group.id)}
                    onOpenEditor={() => onSelectGroup(group.id)}
                    onAddMap={() => onAddMapToGroup(group.id)}
                  />
                  {isExpanded && (
                    <TreeBranch>
                      {groupMaps.map((map) => (
                        <MapTreeItem key={map.id} map={map} selected={map.id === activeMapId} onClick={() => onSelectMap(map.id)} />
                      ))}
                      {groupMaps.length === 0 && (
                        <Typography variant="body2" sx={{ px: 1, py: 0.5, mt: 0.5, color: 'rgba(220,230,245,0.45)' }}>
                          No maps
                        </Typography>
                      )}
                    </TreeBranch>
                  )}
                </Box>
              )
            })}

            {ungroupedMaps.length > 0 || (totalMaps === 0 && !groupsFailed) ? (
              <Box sx={treeSectionSx}>
                <TreeRow
                  label="Ungrouped" look="plain" isOpen={ungroupedExpanded} onToggle={() => setUngroupedExpanded((p) => !p)}
                  trailing={<Count value={ungroupedMaps.length} />}
                />
                {ungroupedExpanded && ungroupedMaps.map((map) => (
                  <MapTreeItem key={map.id} map={map} selected={map.id === activeMapId} onClick={() => onSelectMap(map.id)} />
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

function Count({ value }: { value: number }) {
  return <Typography component="span" variant="body2" sx={{ color: '#667383', flexShrink: 0 }}>{value}</Typography>
}

function GroupHeader({ group, mapCount, expanded, active, onToggleExpand, onOpenEditor, onAddMap }: {
  group: MapGroup
  mapCount: number
  expanded: boolean
  active: boolean
  onToggleExpand: () => void
  onOpenEditor: () => void
  onAddMap: () => void
}) {
  return (
    <TreeRow
      label={group.name} icon={<GroupTypeIcon type={group.type} size={14} />} look="group"
      isSelected={active} onSelect={onOpenEditor}
      isOpen={expanded} onToggle={onToggleExpand} toggleLabel={`${expanded ? 'Collapse' : 'Expand'} ${group.name}`}
      trailing={<>
        {group.isOverworld && (
          <Tooltip title="Overworld">
            <PublicIcon sx={{ fontSize: 10, color: '#4d9cff', flexShrink: 0, opacity: 0.85 }} />
          </Tooltip>
        )}
        <Count value={mapCount} />
      </>}
      actions={
        <Tooltip title="Add map to group">
          <IconButton
            size="small"
            sx={{ alignSelf: 'center', mr: 0.75, p: 0.25, borderRadius: 1, color: '#667383', '&:hover': { color: '#d6dee8', background: 'rgba(255,255,255,0.06)' } }}
            onClick={onAddMap}
          >
            <AddIcon sx={{ fontSize: 12 }} />
          </IconButton>
        </Tooltip>
      }
    />
  )
}

function MapTreeItem({ map, selected, onClick }: { map: GameMap; selected: boolean; onClick: () => void }) {
  return <TreeRow label={map.name} icon={<MapIcon sx={{ fontSize: 12, opacity: 0.6, flexShrink: 0 }} />} isSelected={selected} onSelect={onClick} />
}
