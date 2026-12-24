import { TextField } from '@mui/material'
import { useState } from 'react'
import { inspectorFieldSx } from './tilesetEditorStyles'

type GroupSizeFieldsProps = {
  width: number
  height: number
  onChange: (key: 'width' | 'height', value: number) => void
}

/** Columns and rows of a group. */
export function GroupSizeFields({ width, height, onChange }: GroupSizeFieldsProps) {
  return (
    <>
      <SizeField label="W" value={width} onChange={(value) => onChange('width', value)} />
      <SizeField label="H" value={height} onChange={(value) => onChange('height', value)} />
    </>
  )
}

/** The size changes with Enter or when leaving the field, because half of a typed number is a size too. */
function SizeField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const [text, setText] = useState<string | null>(null)

  const apply = () => {
    const next = Math.floor(Number(text))
    if (next >= 1 && next !== value) onChange(next)
    setText(null)
  }

  return (
    <TextField
      label={label}
      variant="standard"
      size="small"
      type="number"
      value={text ?? value}
      onChange={(event) => setText(event.target.value)}
      onKeyDown={(event) => { if (event.key === 'Enter') apply() }}
      onBlur={apply}
      slotProps={{ htmlInput: { min: 1 } }}
      sx={{ ...inspectorFieldSx, width: 52, flexShrink: 0 }}
    />
  )
}
