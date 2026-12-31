import { Box, Button, List, ListItem, ListItemButton, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import { useMemo, useState } from 'react'
import { DeleteSpriteButton } from './DeleteSpriteButton'
import { AppDialog } from '../AppDialog'
import { dialogCancelButtonSx } from '../dialogButtonStyles'
import { spriteCategory } from '../../model/sprite'
import type { Tileset } from '../../model/types'
import { FittedSpriteFrame } from '../actor-settings/SpriteFrameCanvas'
import { toSpriteOptions } from '../actor-settings/spriteOptions'
import { TilesetPicture } from '../TilePicture'

type TilesetTypeFilter = 'all' | 'background' | 'object'

type AssetChooserDialogProps = {
  open: boolean
  assetType: 'environment' | 'character' | null
  environmentTilesets: Tileset[]
  sprites: Tileset[]
  playerSpriteId?: number
  activeTilesetId: number | null
  onClose: () => void
  onEditTileset: (tileset: Tileset) => void
  onEditSprite: (tileset: Tileset) => void
}

export function AssetChooserDialog({
  open, assetType, environmentTilesets, sprites, playerSpriteId, activeTilesetId, onClose, onEditTileset, onEditSprite,
}: AssetChooserDialogProps) {
  const [tilesetFilter, setTilesetFilter] = useState<TilesetTypeFilter>('all')
  const title = assetType === 'environment' ? 'Edit tileset' : 'Edit sprite'
  const items = useMemo(() => {
    if (assetType !== 'environment') return sprites
    if (tilesetFilter === 'all') return environmentTilesets
    return environmentTilesets.filter((tileset) => tilesetType(tileset) === tilesetFilter)
  }, [assetType, environmentTilesets, sprites, tilesetFilter])
  const frames = useMemo(() => new Map(toSpriteOptions(sprites).map(({ id, previewFrame }) => [id, previewFrame])), [sprites])
  const showTilesetType = assetType === 'environment' && tilesetFilter === 'all'

  return (
    <AppDialog
      open={open}
      onClose={onClose}
      title={title}
      maxWidth="sm"
      actions={<Button onClick={onClose} sx={dialogCancelButtonSx}>Close</Button>}
      contentSx={{ overflowY: 'auto' }}
    >
      {assetType === 'environment' ? (
        <Box sx={{ display: 'flex', justifyContent: 'flex-start', mb: 1.5 }}>
          <ToggleButtonGroup
            exclusive
            value={tilesetFilter}
            onChange={(_event, value: TilesetTypeFilter | null) => { if (value) setTilesetFilter(value) }}
          >
            <ToggleButton value="all">All</ToggleButton>
            <ToggleButton value="background">Background</ToggleButton>
            <ToggleButton value="object">Object</ToggleButton>
          </ToggleButtonGroup>
        </Box>
      ) : null}
      {items.length === 0 ? (
        <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>No assets available yet.</Typography>
      ) : (
        <List disablePadding sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          {items.map((asset) => (
            <ListItem key={asset.id} disablePadding sx={{ gap: 1 }}>
              <ListItemButton
                selected={asset.id === activeTilesetId}
                sx={{ px: 1.5, py: 1.25, borderRadius: 1.5, border: '1px solid', borderColor: asset.id === activeTilesetId ? 'primary.main' : 'divider', alignItems: 'center', gap: 1.5 }}
                onClick={() => {
                  if (assetType === 'environment') {
                    onEditTileset(asset)
                  } else {
                    onEditSprite(asset)
                  }
                  onClose()
                }}
              >
                <Box aria-hidden sx={{ width: 40, height: 40, flexShrink: 0, display: 'grid', placeItems: 'center' }}>
                  {asset.assetType === 'environment'
                    ? <TilesetPicture tileset={asset} size={40} />
                    : <FittedSpriteFrame frame={frames.get(asset.id) ?? null} size={40} />}
                </Box>
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography sx={{ fontSize: 14, fontWeight: 600, color: 'text.primary', overflowWrap: 'anywhere' }}>{asset.name}</Typography>
                  <Typography sx={{ mt: 0.25, fontSize: 12, color: 'text.secondary' }}>
                    {asset.assetType === 'environment'
                      ? showTilesetType ? `${formatTilesetType(asset)} tileset` : 'Tileset'
                      : asset.id === playerSpriteId ? 'Player sprite · Choose another player sprite before deleting this one.' : spriteCategory(asset) === 'effect' ? 'Effect sprite' : 'Character sprite'}
                  </Typography>
                </Box>
              </ListItemButton>
              {assetType === 'character' && asset.assetType === 'character' && asset.id !== playerSpriteId && (
                <DeleteSpriteButton sprite={asset} />
              )}
            </ListItem>
          ))}
        </List>
      )}
    </AppDialog>
  )
}

function tilesetType(tileset: Tileset): Exclude<TilesetTypeFilter, 'all'> {
  return (tileset.type ?? tileset.metadata?.type) === 'object' ? 'object' : 'background'
}

function formatTilesetType(tileset: Tileset): string {
  return tilesetType(tileset) === 'object' ? 'Object' : 'Background'
}
