import { Box, TextField, Typography } from '@mui/material'
import { useState } from 'react'
import type { ExtractedTile, SourceImage } from '../../../model/types'
import { inspectorFieldSx } from './tilesetEditorStyles'

type RegionFieldsProps = {
  tile: ExtractedTile
  /** The image that the tile was cut from. Missing while the images are loading. */
  image: SourceImage | undefined
  onMove: (position: { x: number; y: number }) => void
}

/** Position of a tile on its source image. */
export function RegionFields({ tile, image, onMove }: RegionFieldsProps) {
  const { source } = tile
  if (!source) return null
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: '58px 58px', gap: 1 }}>
      <PositionField label="X" value={source.x} max={image && Math.max(0, image.width - source.width)} onChange={(x) => onMove({ x, y: source.y })} />
      <PositionField label="Y" value={source.y} max={image && Math.max(0, image.height - source.height)} onChange={(y) => onMove({ x: source.x, y })} />
    </Box>
  )
}

/** The tile cannot leave the image. An unfinished input is dropped when the field is left. */
function PositionField({ label, value, max, onChange }: { label: string; value: number; max: number | undefined; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <TextField
      label={label}
      variant="standard"
      size="small"
      type="number"
      disabled={max === undefined}
      value={draft ?? value}
      onChange={(event) => {
        const text = event.target.value
        const position = Math.round(Number(text))
        if (max === undefined || text === '' || !Number.isFinite(position)) return setDraft(text)
        setDraft(null)
        const next = Math.min(max, Math.max(0, position))
        if (next !== value) onChange(next)
      }}
      onBlur={() => setDraft(null)}
      sx={inspectorFieldSx}
    />
  )
}

export function UnknownSourceHint() {
  return (
    <Typography sx={{ fontSize: 12, color: 'text.disabled', lineHeight: 1.45 }}>
      The position cannot be changed, because the source image is not known.
    </Typography>
  )
}
