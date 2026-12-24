import type { ChangeEvent } from 'react'
import { Alert, Box, Button, ButtonBase, MenuItem, Select, Typography } from '@mui/material'
import { AppDialog } from '../../components/AppDialog'
import { EditorToolbarSegment } from '../../components/EditorToolbar'
import { TargetSelector } from './TargetSelector'
import { TilesetOrganizeCollisionStep } from './TilesetOrganizeCollisionStep'
import type { TilesetImportDialogProps } from './types'
import { useTilesetImport } from './useTilesetImport'

export function TilesetImportDialog(props: TilesetImportDialogProps) {
  const {
    workspace,
    actions,
    error,
    saveError,
    retrySave,
    sourceImage,
    uploadingFileName,
    selectFile,
    selectedDestinationTilesetId,
    setSelectedDestinationTilesetId,
    approvedTiles,
    gridW,
    gridH,
    organizeSelectedTileIds,
    handleSetActiveGroupId,
    handleCreateLocalGroup,
    handleAssignSelectedToGroup,
    handleToggleSourceRegion,
    handleCreateSourceRegionTile,
  } = useTilesetImport(props)
  const destinationTilesets = (props.availableTilesets ?? []).filter((tileset) => tileset.assetType === 'environment')

  return (
    <AppDialog
      open={props.open}
      onClose={props.onClose}
      title="Import tiles"
      height="min(900px, calc(100vh - 40px))"
      contentSx={{ p: '0 !important', pt: '0 !important', overflow: 'hidden' }}
    >
      {(saveError ?? error) && (
        <Box sx={{ px: 3, pt: 1.5, flexShrink: 0 }}>
          <Alert
            severity="error"
            action={saveError && <Button color="inherit" size="small" onClick={retrySave}>Try again</Button>}
          >
            {saveError ?? error}
          </Alert>
        </Box>
      )}
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <TilesetOrganizeCollisionStep
            workspace={workspace}
            actions={actions}
            tilesets={destinationTilesets}
            approvedTiles={approvedTiles}
            sourceImage={sourceImage}
            sourceGridW={gridW}
            sourceGridH={gridH}
            hasTargetTileset={selectedDestinationTilesetId !== ''}
            sourceToolbarContent={
              <ImportCanvasToolbar
                fileName={sourceImage?.fileName ?? uploadingFileName}
                tilesets={destinationTilesets}
                selectedTilesetId={selectedDestinationTilesetId}
                onSelectTileset={setSelectedDestinationTilesetId}
                onSelectFile={selectFile}
              />
            }
            targetSelector={
              <TargetSelector
                projectId={props.projectId}
                tilesets={destinationTilesets}
                selectedTilesetId={selectedDestinationTilesetId}
                selectedGroupId={workspace.activeGroup?.id ?? null}
                groups={workspace.groups}
                runRequest={workspace.enqueue}
                onSelectGroup={handleSetActiveGroupId}
                onLocalGroupCreated={handleCreateLocalGroup}
              />
            }
            organizeSelectedTileIds={organizeSelectedTileIds}
            onToggleSourceRegion={handleToggleSourceRegion}
            onCreateSourceRegionTile={handleCreateSourceRegionTile}
            onAssignSelectedToGroup={handleAssignSelectedToGroup}
          />
      </Box>
    </AppDialog>
  )
}

function ImportCanvasToolbar({
  fileName,
  tilesets,
  selectedTilesetId,
  onSelectTileset,
  onSelectFile,
}: {
  fileName: string | null | undefined
  tilesets: Array<{ id: number; name: string }>
  selectedTilesetId: number | ''
  onSelectTileset: (tilesetId: number | '') => void
  onSelectFile: (file: File | null) => void
}) {
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
      <EditorToolbarSegment width={180} sx={{ px: 0, overflow: 'hidden' }}>
        <ButtonBase
          component="label"
          sx={{
            width: '100%',
            height: '100%',
            px: 1.5,
            justifyContent: 'flex-start',
            color: fileName ? '#d6dee8' : '#8f9baa',
          }}
        >
          <Typography noWrap component="span" sx={{ fontSize: 12, maxWidth: 150 }}>
            {fileName ?? 'Choose PNG'}
          </Typography>
          <Box
            component="input"
            hidden
            type="file"
            accept=".png,image/png"
            onChange={(event: ChangeEvent<HTMLInputElement>) => {
              onSelectFile(event.target.files?.[0] ?? null)
              // Otherwise the same file could not be chosen again after an error.
              event.target.value = ''
            }}
          />
        </ButtonBase>
      </EditorToolbarSegment>
      <EditorToolbarSegment width={220} sx={{ px: 0 }}>
        <Select
          value={selectedTilesetId === '' ? '' : String(selectedTilesetId)}
          displayEmpty
          variant="standard"
          disableUnderline
          onChange={(event) => {
            const value = event.target.value
            onSelectTileset(value === '' ? '' : Number(value))
          }}
          sx={topBarSelectSx}
        >
          <MenuItem value="">Select tileset</MenuItem>
          {tilesets.map((tileset) => (
            <MenuItem key={tileset.id} value={String(tileset.id)}>{tileset.name}</MenuItem>
          ))}
        </Select>
      </EditorToolbarSegment>
    </Box>
  )
}

const topBarSelectSx = {
  width: '100%',
  height: '100%',
  color: '#8f9baa',
  fontSize: 12,
  '& .MuiSelect-select': {
    py: 0,
    px: 1.5,
    display: 'flex',
    alignItems: 'center',
  },
  '& .MuiSvgIcon-root': {
    fontSize: 16,
    color: '#8f9baa',
  },
}
