import SettingsIcon from '@mui/icons-material/SettingsOutlined'
import { Box, Button, FormControl, InputLabel, MenuItem, Popover, Select, TextField } from '@mui/material'
import { useState } from 'react'
import type { Tileset } from '../../../model/types'
import type { TilesetDetails } from '../useTilesetDetails'
import { headerControlSx, inspectorFieldSx, inspectorSelectSx } from './tilesetEditorStyles'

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
        variant="standard"
        disableUnderline
        displayEmpty
        value={tileset ? String(tileset.id) : ''}
        onChange={(event) => onSelectTileset(event.target.value === '' ? null : Number(event.target.value))}
        SelectDisplayProps={{ 'aria-label': 'Tileset' }}
        sx={{ ...headerControlSx, ml: 2, mr: 1, minWidth: 160, maxWidth: 280, '& .MuiSelect-select': { pl: 1.5 } }}
      >
        <MenuItem value="">Select tileset</MenuItem>
        {tilesets.map(({ id, name }) => <MenuItem key={id} value={String(id)}>{name}</MenuItem>)}
      </Select>
      {tileset && (
        <Button
          startIcon={<SettingsIcon />}
          aria-haspopup="true"
          onClick={(event) => setSettingsAnchor(event.currentTarget)}
          sx={{ ...headerControlSx, px: 1.5 }}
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
            variant="standard"
            size="small"
            label="Tileset name"
            value={details.name}
            onChange={(event) => details.setName(event.target.value)}
            onBlur={details.saveName}
            sx={inspectorFieldSx}
          />
          <FormControl variant="standard" size="small">
            <InputLabel>Tileset type</InputLabel>
            <Select value={details.type} onChange={(event) => details.saveType(event.target.value)} sx={inspectorSelectSx}>
              <MenuItem value="background">Background</MenuItem>
              <MenuItem value="object">Object</MenuItem>
            </Select>
          </FormControl>
        </Box>
      </Popover>
    </>
  )
}
