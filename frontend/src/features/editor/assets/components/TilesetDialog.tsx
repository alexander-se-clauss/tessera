import CloseIcon from '@mui/icons-material/Close'
import { Box, Button, IconButton, Tooltip, Typography } from '@mui/material'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { useGetTilesetQuery } from '../../tilesets'
import { AppDialog } from '../../components/AppDialog'
import type { Tileset } from '../../model/types'
import { miniActionSx } from '../../components/miniActionSx'
import { regionsSize } from './groupEdits'
import type { SourceRegion } from './sourceRegionTiles'
import { EmptySurface } from './tileset-editor/EmptySurface'
import { GroupForm } from './tileset-editor/GroupForm'
import { GroupList } from './tileset-editor/GroupList'
import { LayoutPanel } from './tileset-editor/LayoutPanel'
import { PickerHint } from './tileset-editor/PickerHint'
import { SourceImageList } from './tileset-editor/SourceImageList'
import { SourceRegionPanel } from './tileset-editor/SourceRegionPanel'
import { TileInspector } from './tileset-editor/TileInspector'
import { sectionLabelSx } from './tileset-editor/tilesetEditorStyles'
import { TilesetHeader } from './tileset-editor/TilesetHeader'
import { UploadImageButton } from './tileset-editor/UploadImageButton'
import { useAssignRegions } from './useAssignRegions'
import { usedRegions } from './usedRegions'
import { useSourceImage } from './useSourceImage'
import { useSourceRegionTiles } from './useSourceRegionTiles'
import { useTileActions } from './useTileActions'
import { useTilePicker } from './useTilePicker'
import { useTilesetDetails } from './useTilesetDetails'
import { useTilesetWorkspace } from './useTilesetWorkspace'

const DEFAULT_TILE_SIZE = 16
const HIGHLIGHT_TIME = 1500
const NO_TAGS: string[] = []

type TilesetDialogProps = {
  open: boolean
  /** Opens the dialog together with the source image, to import tiles. */
  isImport: boolean
  projectId: number
  availableTilesets: Tileset[]
  /** Selected when the dialog opens. Can still be missing in the available tilesets if it was just created. */
  initialTilesetId: number | null
  /** Selects this tile and opens its states. */
  initialTileIndex?: number
  /** The contact tags of all item actions of the project. */
  contactTags?: string[]
  onClose: () => void
}

/** Edits a tileset, and adds tiles to it from a source image. */
export function TilesetDialog({ open, isImport, projectId, availableTilesets, initialTilesetId, initialTileIndex, contactTags = NO_TAGS, onClose }: TilesetDialogProps) {
  const [title, setTitle] = useState('')
  const [isSnapping, setIsSnapping] = useState(true)
  const [isSourceOpen, setIsSourceOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tilesetId, setTilesetId] = useState<number | null>(null)
  /** Tiles for the selected regions of the source image. */
  const [selectedRegionIds, setSelectedRegionIds] = useState<number[]>([])
  const clearRegions = () => setSelectedRegionIds([])
  /** Tiles that were just added, to highlight them in their group. */
  const [addedTileIds, setAddedTileIds] = useState<number[]>([])
  const showAddedTiles = (tileIds: number[]) => {
    setAddedTileIds(tileIds)
    window.setTimeout(() => setAddedTileIds((current) => (current === tileIds ? [] : current)), HIGHLIGHT_TIME)
  }

  const tilesets = availableTilesets.filter((tileset) => tileset.assetType === 'environment')
  const { currentData: latestTileset } = useGetTilesetQuery(tilesetId ?? 0, { skip: !open || tilesetId === null })
  const workspace = useTilesetWorkspace({
    projectId,
    tileset: latestTileset ?? tilesets.find((tileset) => tileset.id === tilesetId) ?? null,
    setError,
    // The IDs of the regions would collide with the tiles of the next tileset.
    onLoad: clearRegions,
  })
  const { activeGroup, tileset, tiles } = workspace
  const details = useTilesetDetails(workspace)
  const source = useSourceImage({ projectId, setError, onClear: clearRegions })
  const actions = useTileActions({ workspace, sourceImage: source.image, setError })
  const picker = useTilePicker({ workspace, actions, sourceImageUrl: source.image?.imageUrl })
  const imageId = source.image?.id
  const regionsInGroups = useMemo(() => (imageId === undefined ? [] : usedRegions({
    groups: workspace.groups,
    tiles,
    activeGroupId: activeGroup?.id,
    selectedTileId: picker.editedTileId,
    imageId,
  })), [activeGroup?.id, imageId, picker.editedTileId, tiles, workspace.groups])
  const { toggleRegions, createRegionTile } = useSourceRegionTiles({
    sourceImage: source.image,
    tiles,
    setTiles: workspace.setTiles,
    setSelectedTileIds: setSelectedRegionIds,
  })
  const assignRegions = useAssignRegions({ draft: workspace, setError })

  const selectTileset = (next: Tileset | null, tileIndex?: number) => {
    setTilesetId(next?.id ?? null)
    setError(null)
    details.reset()
    workspace.load(next, tileIndex)
  }

  /** Whether a tileset was chosen since the dialog was opened, by the user or initially. */
  const isTilesetChosen = useRef(false)
  const selectInitialTileset = useEffectEvent(() => {
    if (isTilesetChosen.current) return
    const initial = tilesets.find((candidate) => candidate.id === initialTilesetId)
    if (!initial) return
    isTilesetChosen.current = true
    selectTileset(initial, initialTileIndex)
  })
  const start = useEffectEvent(() => {
    setTitle(isImport ? 'Import tiles' : 'Edit tileset')
    setIsSourceOpen(isImport)
    setIsSnapping(true)
  })
  const end = useEffectEvent(() => {
    isTilesetChosen.current = false
    selectTileset(null)
    source.clear()
  })
  useEffect(() => {
    if (open) start()
    else end()
  }, [open])
  useEffect(() => {
    if (open) selectInitialTileset()
  }, [availableTilesets, initialTilesetId, open])

  /** Starts with the image of the selected tile. While something is picked for it, an open image stays. */
  const openSource = () => {
    setIsSourceOpen(true)
    if (picker.kind && source.image) return
    const imageId = tiles.find((tile) => tile.id === picker.editedTileId)?.source?.imageId
    const image = workspace.sourceImages.find((candidate) => candidate.id === imageId)
    if (image) source.select(image)
  }

  const pickRegion = (region: SourceRegion) => {
    if (!picker.target) return
    if (picker.kind === 'state') {
      actions.setStateSpriteFromImage(picker.target, region)
    } else {
      const tile = createRegionTile(region)
      if (!tile) return
      actions.addFrame(picker.target, tile)
    }
    picker.finish()
  }

  /** Without a group, a new one is created in the size of the selection. */
  const addSelectedRegions = () => {
    const regions = selectedRegionIds.flatMap((id) => tiles.find((tile) => tile.id === id) ?? [])
    const { width, height } = regionsSize(regions)
    const group = activeGroup ?? workspace.createGroup(width, height)
    if (!activeGroup) {
      workspace.addGroup(group)
      workspace.persistence.addGroup(group)
    }
    assignRegions(group, regions)
    clearRegions()
    showAddedTiles(regions.map((tile) => tile.id))
  }

  const retry = () => {
    details.retry()
    workspace.persistence.retrySave()
  }
  const saveError = details.error ?? workspace.saveError

  return (
    <AppDialog
      open={open}
      onClose={onClose}
      title={title}
      closesOnEscape={picker.kind === null}
      titleAdornment={
        <>
          <TilesetHeader
            tileset={tileset}
            tilesets={tilesets}
            details={details}
            onSelectTileset={(id) => {
              isTilesetChosen.current = true
              selectTileset(tilesets.find((candidate) => candidate.id === id) ?? null)
            }}
          />
          <PickerHint kind={picker.kind} hasSourceImage={isSourceOpen && source.image !== null} onCancel={picker.finish} />
        </>
      }
      error={saveError ?? error}
      errorAction={saveError && <Button color="inherit" size="small" onClick={retry}>Try again</Button>}
      maxWidth={isSourceOpen ? 'xl' : 'lg'}
      height="min(900px, calc(100vh - 40px))"
      contentSx={{ p: '0 !important', overflowX: 'auto', overflowY: 'hidden' }}
    >
      <Box sx={{ ...layoutSx, ...(isSourceOpen ? withSourceSx : withoutSourceSx) }}>
        {isSourceOpen && (
          <Box sx={{ minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 2, p: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexShrink: 0 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
                <Typography noWrap sx={source.image ? { fontSize: 13, color: '#d6dee8' } : sectionLabelSx}>
                  {source.image?.fileName ?? 'Source image'}
                </Typography>
                {source.image && <Button onClick={source.clear} sx={{ ...miniActionSx, flexShrink: 0 }}>Change image</Button>}
                <UploadImageButton onSelectFile={source.upload} />
              </Box>
              <Tooltip title="Close source image">
                <IconButton
                  size="small"
                  onClick={() => {
                    setIsSourceOpen(false)
                    clearRegions()
                  }}
                  sx={{ color: '#8f9baa' }}
                >
                  <CloseIcon sx={{ fontSize: 16 }} />
                </IconButton>
              </Tooltip>
            </Box>
            {source.image ? (
              <SourceRegionPanel
                key={source.image.id}
                imageUrl={source.image.imageUrl}
                imageWidth={source.image.width}
                imageHeight={source.image.height}
                gridW={tileset?.tileWidth ?? DEFAULT_TILE_SIZE}
                gridH={tileset?.tileHeight ?? DEFAULT_TILE_SIZE}
                tiles={tiles}
                selectedTileIds={selectedRegionIds}
                usedRegions={regionsInGroups}
                isSnapping={isSnapping}
                onChangeSnapping={setIsSnapping}
                picking={picker.kind}
                onToggleSourceRegion={toggleRegions}
                onPickRegion={pickRegion}
                onAddSelected={addSelectedRegions}
                onClearSelected={clearRegions}
                target={tileset && (activeGroup?.name ?? 'new group')}
              />
            ) : source.uploadingFileName ? (
              <EmptySurface message={`Uploading ${source.uploadingFileName}…`} />
            ) : (
              <SourceImageList projectId={projectId} onSelect={source.select} />
            )}
          </Box>
        )}

        <Box sx={{ minWidth: 0, minHeight: 0, display: 'flex', flexDirection: isSourceOpen ? 'column' : 'row', gap: 2, p: 2 }}>
          <Box sx={{ minHeight: 0, flexShrink: isSourceOpen ? 1 : 0, width: isSourceOpen ? 'auto' : 280, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
            <GroupList workspace={workspace} />
          </Box>
          {activeGroup && (
            <Box sx={groupLayoutSx}>
              <LayoutPanel
                workspace={workspace}
                actions={actions}
                picker={picker}
                tilesets={tilesets}
                addedTileIds={addedTileIds}
                isSourceOpen={isSourceOpen}
                onOpenSource={openSource}
              />
            </Box>
          )}
        </Box>

        <Box sx={{ minWidth: 0, minHeight: 0, p: 2, pl: 1 }}>
          {activeGroup && (
            <Box sx={inspectorSx}>
              {picker.editedTileId === null && <GroupForm workspace={workspace} />}
              <TileInspector contactTags={contactTags} workspace={workspace} actions={actions} picker={picker} initialTab={initialTileIndex === undefined ? 'pixels' : 'states'} />
            </Box>
          )}
        </Box>
      </Box>
    </AppDialog>
  )
}

const layoutSx = {
  display: 'grid',
  gridTemplateRows: 'minmax(0, 1fr)',
  flex: 1,
  minHeight: 0,
}

/** The tiles of the active group, in the color of its row in the list. */
const groupLayoutSx = {
  flex: '1 1 0',
  minWidth: 0,
  // The name of the group and two rows of tiles.
  minHeight: 192,
  overflowY: 'auto',
  display: 'flex',
  flexDirection: 'column',
  gap: 1.5,
  p: 2,
  borderRadius: '16px',
  bgcolor: 'rgba(93,158,255,0.05)',
}

/** Settings of the selected group or tile. The tone separates them from the content. */
const inspectorSx = {
  height: '100%',
  boxSizing: 'border-box',
  overflowY: 'auto',
  display: 'flex',
  flexDirection: 'column',
  gap: 1.5,
  p: 2,
  borderRadius: '16px',
  bgcolor: 'rgba(255,255,255,0.035)',
}

/** The source image needs the width, so the groups are above their layout. */
const withSourceSx = {
  minWidth: 1140,
  gridTemplateColumns: 'minmax(0, 1fr) 312px 360px',
}

const withoutSourceSx = {
  minWidth: 900,
  gridTemplateColumns: 'minmax(0, 1fr) 360px',
}
