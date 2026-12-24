import AddIcon from '@mui/icons-material/Add'
import DeleteIcon from '@mui/icons-material/Delete'
import { Box, Button, FormControl, IconButton, InputLabel, MenuItem, Select, Stack, TextField, Tooltip, Typography } from '@mui/material'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { useAuthErrorMessage } from '../../../auth/hooks/useAuthErrorMessage'
import { AppDialog } from '../../components/AppDialog'
import {
  useGetTilesetQuery,
  useUpdateTilesetMutation,
} from '../../api/editorApi'
import { requestErrorMessage } from '../../model/requestErrorMessage'
import type { TileType, Tileset } from '../../model/types'
import { createGroupDraft, tilesetKind } from './groupEdits'
import type { GroupDraft, TileOverride } from './types'
import { TileLayoutPreview } from './tileset-editor/TileLayoutPreview'
import { useTilesetWorkspace } from './useTilesetWorkspace'

type Props = {
  open: boolean
  projectId: number
  tileset: Tileset | null
  onClose: () => void
}

type Details = { name?: string; type?: 'background' | 'object' }

export function EditTilesetDialog({ open, projectId, tileset, onClose }: Props) {
  const { currentData: freshTileset } = useGetTilesetQuery(tileset?.id ?? 0, { skip: !open || !tileset })
  const activeTileset = freshTileset ?? tileset
  const [updateTileset] = useUpdateTilesetMutation()
  const { isAuthFailure } = useAuthErrorMessage()
  const [error, setError] = useState<string | null>(null)
  const [detailsError, setDetailsError] = useState<string | null>(null)
  /** The name in the text field, once it was changed. */
  const [draftName, setDraftName] = useState<string | null>(null)
  /** All changes of name and type since the dialog was opened. */
  const details = useRef<Details>({})
  const workspace = useTilesetWorkspace({ projectId, tileset: activeTileset, setError })
  const { activeGroup, groups, selectedTileId } = workspace

  const start = useEffectEvent(() => {
    details.current = {}
    setDraftName(null)
    setDetailsError(null)
    setError(null)
    workspace.load(open ? activeTileset : null)
  })
  useEffect(() => { start() }, [activeTileset?.id, open])

  const activeTileOverrides = useMemo(
    () => ((activeGroup?.metadata.tileOverrides ?? {}) as Record<string, TileOverride>),
    [activeGroup],
  )

  const saveName = () => {
    if (!activeTileset || draftName === null) return
    const name = draftName.trim()
    if (!name || (name === (details.current.name ?? activeTileset.name) && !detailsError)) return
    setDraftName(name)
    saveDetails({ name })
  }

  /** Name and type are saved after the requests that are still waiting, because all of them change the same tileset. */
  const saveDetails = (changes: Details) => {
    if (!activeTileset) return
    Object.assign(details.current, changes)
    const changed = details.current
    void workspace.enqueue(async () => {
      const type = changed.type ?? tilesetType
      try {
        await updateTileset({
          tilesetId: activeTileset.id,
          body: {
            name: changed.name ?? activeTileset.name,
            type,
            assetType: activeTileset.assetType,
            tileWidth: activeTileset.tileWidth,
            tileHeight: activeTileset.tileHeight,
            columns: activeTileset.columns,
            rows: activeTileset.rows,
            margin: activeTileset.margin,
            spacing: activeTileset.spacing,
            metadata: { ...(activeTileset.metadata ?? {}), type },
          },
        }).unwrap()
        if (changed === details.current) setDetailsError(null)
      } catch (reason) {
        if (changed === details.current && !isAuthFailure(reason)) setDetailsError(requestErrorMessage('Could not save the tileset.', reason))
      }
    })
  }

  const retry = () => {
    if (detailsError) saveDetails({})
    workspace.retrySave()
  }

  const addGroup = () => {
    workspace.addGroup(createGroupDraft(crypto.randomUUID(), `Group ${groups.length + 1}`, tilesetType === 'object' ? 'object' : 'floor', 1, 1))
  }

  const tilesetType = activeTileset ? tilesetKind(activeTileset) : 'background'

  if (!activeTileset) return null

  return (
    <AppDialog
      open={open}
      onClose={onClose}
      title="Edit tileset"
      error={detailsError ?? workspace.saveError ?? error}
      errorAction={(detailsError || workspace.saveError) && <Button color="inherit" size="small" onClick={retry}>Try again</Button>}
      maxWidth="lg"
      height="min(860px, calc(100vh - 40px))"
      contentSx={{ overflow: 'hidden', p: 0 }}
    >
      <Box sx={{ display: 'grid', gridTemplateColumns: '260px minmax(0, 1fr) 350px', minHeight: 0, flex: 1 }}>
        <Box sx={{ borderRight: '1px solid rgba(255,255,255,0.07)', p: 2, display: 'flex', flexDirection: 'column', gap: 2, minHeight: 0 }}>
          <TextField
            variant="standard"
            label="Tileset name"
            value={draftName ?? activeTileset.name}
            disabled={!activeTileset}
            onChange={(event) => setDraftName(event.target.value)}
            onBlur={saveName}
          />
          <FormControl variant="standard" size="small" disabled={!activeTileset}>
            <InputLabel>Type</InputLabel>
            <Select
              value={tilesetType}
              label="Type"
              onChange={(event) => saveDetails({ type: event.target.value as 'background' | 'object' })}
            >
              <MenuItem value="background">Background</MenuItem>
              <MenuItem value="object">Object</MenuItem>
            </Select>
          </FormControl>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 1 }}>
            <Typography sx={sectionHeadingSx}>Groups</Typography>
            <Tooltip title="Add group">
              <span>
              <IconButton size="small" disabled={!activeTileset} onClick={addGroup} sx={{ color: '#4d9cff' }}>
                <AddIcon sx={{ fontSize: 18 }} />
              </IconButton>
              </span>
            </Tooltip>
          </Box>
          <Stack spacing={0.75} sx={{ overflowY: 'auto', minHeight: 0 }}>
            {groups.length === 0 && !activeTileset ? (
              <Typography sx={{ fontSize: 12, color: '#667383', px: 1 }}>Select a tileset to edit groups.</Typography>
            ) : groups.map((group) => (
              <Box
                key={group.id}
                onClick={() => workspace.selectGroup(group.id)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  px: 1,
                  py: 0.75,
                  borderRadius: '6px',
                  cursor: 'pointer',
                  bgcolor: activeGroup?.id === group.id ? 'rgba(77,156,255,0.12)' : 'transparent',
                  color: activeGroup?.id === group.id ? '#d6dee8' : '#8f9baa',
                  '&:hover': { bgcolor: activeGroup?.id === group.id ? 'rgba(77,156,255,0.14)' : 'rgba(255,255,255,0.045)' },
                }}
              >
                <Box sx={{ width: 2, alignSelf: 'stretch', bgcolor: activeGroup?.id === group.id ? '#4d9cff' : 'transparent' }} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography noWrap sx={{ fontSize: 13 }}>{group.name}</Typography>
                  <Typography sx={{ fontSize: 11, color: '#667383' }}>{Number(group.metadata.width ?? 1)}x{Number(group.metadata.height ?? 1)} · {group.tileRefs.length} tiles</Typography>
                </Box>
              </Box>
            ))}
          </Stack>
        </Box>

        <Box sx={{ minWidth: 0, overflowY: 'auto', p: 2.5, ...workspacePatternSx }}>
          {activeTileset ? (
            <TileLayoutPreview
              activeGroup={activeGroup}
              groups={groups}
              tiles={workspace.tiles}
              selectedTileId={selectedTileId}
              draggedItem={workspace.draggedItem}
              tileOverrides={activeTileOverrides}
              tileWidth={activeTileset.tileWidth}
              tileHeight={activeTileset.tileHeight}
              highlightedTileId={null}
              fadingTileId={null}
              flashActive={false}
              onSetSelectedTileId={workspace.setSelectedTileId}
              onSetDraggedLayoutItem={workspace.setDraggedItem}
              onMoveLayoutItem={workspace.moveLayoutItem}
              onRemoveTile={workspace.removeTile}
              onOpenContextMenu={() => undefined}
            />
          ) : (
            <Box sx={{ minHeight: 220, display: 'grid', placeItems: 'center', border: '1px dashed rgba(255,255,255,0.08)', color: '#667383', fontSize: 13 }}>
              Select a tileset to preview its group layout.
            </Box>
          )}
        </Box>

        <Box sx={{ borderLeft: '1px solid rgba(255,255,255,0.07)', p: 2, overflowY: 'auto', minHeight: 0 }}>
          {activeGroup ? (
            <GroupDetails
              group={activeGroup}
              tilesetType={tilesetType}
              onDelete={() => workspace.deleteGroup(activeGroup.id)}
              onRename={(name) => workspace.renameGroup(activeGroup.id, name)}
              onUpdateDimension={(key, value) => workspace.updateGroupDimension(activeGroup.id, key, value)}
              onUpdateTileType={(tileType) => workspace.updateGroupTileType(activeGroup.id, tileType)}
            />
          ) : !activeTileset ? (
            <DisabledGroupDetails />
          ) : (
            <Typography sx={{ fontSize: 13, color: '#667383' }}>{groups.length ? 'Select a group.' : 'Add a group first.'}</Typography>
          )}
        </Box>
      </Box>
    </AppDialog>
  )
}

function DisabledGroupDetails() {
  return (
    <Stack spacing={2}>
      <Typography sx={sectionHeadingSx}>Group details</Typography>
      <TextField variant="standard" label="Name" value="" disabled />
      <Box sx={{ display: 'grid', gridTemplateColumns: '64px 64px minmax(0, 1fr)', gap: 1 }}>
        <TextField variant="standard" label="Cols" value="" disabled />
        <TextField variant="standard" label="Rows" value="" disabled />
        <TextField variant="standard" label="Type" value="" disabled />
      </Box>
      <Box sx={{ pt: 1, borderTop: '1px solid rgba(255,255,255,0.07)' }}>
        <Button disabled startIcon={<DeleteIcon />} sx={{ color: '#E24B4A', textTransform: 'none', fontSize: 12 }}>
          Delete group
        </Button>
      </Box>
    </Stack>
  )
}

function GroupDetails({
  group,
  tilesetType,
  onDelete,
  onRename,
  onUpdateDimension,
  onUpdateTileType,
}: {
  group: GroupDraft
  tilesetType: 'background' | 'object'
  onDelete: () => void
  onRename: (name: string) => void
  onUpdateDimension: (key: 'width' | 'height', value: number) => void
  onUpdateTileType: (tileType: TileType) => void
}) {
  const width = Number(group.metadata.width ?? 1)
  const height = Number(group.metadata.height ?? 1)
  const type = String(group.metadata.tileType ?? 'floor')

  return (
    <Stack spacing={2}>
      <Typography sx={sectionHeadingSx}>Group details</Typography>
      <TextField
        variant="standard"
        label="Name"
        value={group.name}
        onChange={(event) => onRename(event.target.value)}
      />
      <Box sx={{ display: 'grid', gridTemplateColumns: tilesetType === 'object' ? '1fr 1fr' : '64px 64px minmax(0, 1fr)', gap: 1 }}>
        <TextField
          variant="standard"
          label="Cols"
          type="number"
          value={width}
          onChange={(event) => onUpdateDimension('width', Number(event.target.value) || 1)}
        />
        <TextField
          variant="standard"
          label="Rows"
          type="number"
          value={height}
          onChange={(event) => onUpdateDimension('height', Number(event.target.value) || 1)}
        />
        {tilesetType !== 'object' ? (
          <FormControl variant="standard" size="small">
            <InputLabel>Type</InputLabel>
            <Select
              value={type}
              onChange={(event) => onUpdateTileType(event.target.value as TileType)}
            >
              <MenuItem value="floor">Floor</MenuItem>
              <MenuItem value="wall">Wall</MenuItem>
              <MenuItem value="water">Water</MenuItem>
              {/* Left over from a time when the tileset had the type "Object". */}
              {type === 'object' && <MenuItem value="object">Object</MenuItem>}
            </Select>
          </FormControl>
        ) : null}
      </Box>
      <Box sx={{ pt: 1, borderTop: '1px solid rgba(255,255,255,0.07)' }}>
        <Button
          startIcon={<DeleteIcon />}
          onClick={onDelete}
          sx={{ color: '#E24B4A', textTransform: 'none', fontSize: 12 }}
        >
          Delete group
        </Button>
      </Box>
    </Stack>
  )
}

const sectionHeadingSx = {
  fontSize: 11,
  textTransform: 'uppercase',
  letterSpacing: '0.08em',
  color: '#9aa6b5',
  fontWeight: 700,
}

const workspacePatternSx = {
  backgroundColor: '#0f151d',
  backgroundImage: `
    radial-gradient(circle at center, rgba(255,255,255,0.025), transparent 58%),
    linear-gradient(rgba(255,255,255,0.025) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255,255,255,0.025) 1px, transparent 1px)
  `,
  backgroundSize: '100% 100%, 40px 40px, 40px 40px',
}
