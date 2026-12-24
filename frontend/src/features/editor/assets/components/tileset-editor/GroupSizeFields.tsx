import { TextField } from '@mui/material'
import { inspectorFieldSx } from './tilesetEditorStyles'

type GroupSizeFieldsProps = {
  width: number
  height: number
  onChange: (key: 'width' | 'height', value: number) => void
}

/** Columns and rows of a group. */
export function GroupSizeFields({ width, height, onChange }: GroupSizeFieldsProps) {
  const field = (label: string, key: 'width' | 'height', value: number) => (
    <TextField
      label={label}
      variant="standard"
      size="small"
      type="number"
      value={value}
      onChange={(event) => onChange(key, Math.max(1, Number(event.target.value || 1)))}
      sx={{ ...inspectorFieldSx, width: 52, flexShrink: 0 }}
    />
  )
  return (
    <>
      {field('W', 'width', width)}
      {field('H', 'height', height)}
    </>
  )
}
