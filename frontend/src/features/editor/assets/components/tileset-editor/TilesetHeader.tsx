import SettingsIcon from '@mui/icons-material/SettingsOutlined'
import { Box, Button, MenuItem, Popover, Select, TextField } from '@mui/material'
import { useState } from 'react'
import { IconLabel } from '../../../components/IconLabel'
import { TilesetPicture } from '../../../components/TilePicture'
import type { Tileset } from '../../../model/types'
import type { TilesetKind } from '../../../model/tilesetKind'
import type { TilesetDetails } from '../useTilesetDetails'
import { headerButtonSx } from './tilesetEditorStyles'

type TilesetHeaderProps = {
  tileset: Tileset | null
  tilesets: Tileset[]
  details: TilesetDetails
  onSelectTileset: (tilesetId: number | null) => void
}

/** Chooses the tileset in the header of the dialog. Name and type are behind a button, because they rarely change. */
export function TilesetHeader({ tileset, tilesets, details, onSelectTileset }: TilesetHeaderProps) {
  const [settingsAnchor, setSettingsAnchor] = useState<HTMLElement | null>(null)

  const closeSettings = () => {
    details.saveName()
    setSettingsAnchor(null)
  }

  return (
    <>
      <Select
        displayEmpty
        value={tileset ? String(tileset.id) : ''}
        onChange={(event) => onSelectTileset(event.target.value === '' ? null : Number(event.target.value))}
        SelectDisplayProps={{ 'aria-label': 'Tileset' }}
        sx={{ ml: 2, mr: 1, minWidth: 160, maxWidth: 280, flexShrink: 0 }}
      >
        <MenuItem value="">Select tileset</MenuItem>
        {tilesets.map((option) => <MenuItem key={option.id} value={String(option.id)}><IconLabel icon={<TilesetPicture tileset={option} />}>{option.name}</IconLabel></MenuItem>)}
      </Select>
      {tileset && (
        <Button
          startIcon={<SettingsIcon />}
          aria-haspopup="true"
          onClick={(event) => setSettingsAnchor(event.currentTarget)}
          sx={headerButtonSx}
        >
          Tileset settings
        </Button>
      )}
      <Popover
        open={settingsAnchor !== null}
        anchorEl={settingsAnchor}
        onClose={closeSettings}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        slotProps={{ paper: { sx: { mt: 1, borderRadius: '16px' } } }}
      >
        <Box data-testid="tileset-settings" sx={{ p: 2, width: 248, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <TextField
            label="Tileset name"
            value={details.name}
            onChange={(event) => details.setName(event.target.value)}
            onBlur={details.saveName}
          />
          <TextField select label="Tileset type" value={details.type} onChange={(event) => details.saveType(event.target.value as TilesetKind)}>
            <MenuItem value="background">Background</MenuItem>
            <MenuItem value="object">Object</MenuItem>
          </TextField>
        </Box>
      </Popover>
    </>
  )
}
