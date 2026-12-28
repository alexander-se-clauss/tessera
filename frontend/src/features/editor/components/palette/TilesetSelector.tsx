import { MenuItem, Select } from '@mui/material'
import type { Tileset } from '../../model/types'
import { IconLabel } from '../IconLabel'
import { TilesetPicture } from '../TilePicture'

/**
 * An exception from the shared field style: the select is part of the tab bar, which is only as high as a field.
 * It looks like the tabs beside it, because a frame would fill the whole bar.
 */
export function TilesetSelector({
  value,
  tilesets,
  onChange,
}: {
  value: number | null
  tilesets: Tileset[]
  onChange: (tilesetId: number | null) => void
}) {
  return (
    <Select
      value={value ?? ''}
      onChange={(event) => onChange(Number(event.target.value) || null)}
      variant="standard"
      disableUnderline
      displayEmpty
      sx={{
        ml: 'auto',
        mr: 1.25,
        maxWidth: { xs: 120, sm: 180, md: 240 },
        minWidth: 0,
        flexShrink: 1,
        color: '#d6dee8',
        '& .MuiSelect-select': {
          py: 0,
          pl: 1,
          pr: '22px !important',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        },
        '& .MuiSvgIcon-root': { fontSize: 16, color: '#8f9baa', opacity: 0.75 },
      }}
    >
      <MenuItem value="">No tileset</MenuItem>
      {tilesets.map((tileset) => (
        <MenuItem key={tileset.id} value={tileset.id}>
          <IconLabel icon={<TilesetPicture tileset={tileset} size={20} />} size={20}>{tileset.name}</IconLabel>
        </MenuItem>
      ))}
    </Select>
  )
}
