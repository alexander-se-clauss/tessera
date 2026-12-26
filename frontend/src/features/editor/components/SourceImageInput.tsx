import { sectionLabelSx } from './assetDialogStyles'
import UploadIcon from '@mui/icons-material/UploadFileOutlined'
import { Box, Button, Typography } from '@mui/material'
import type { ChangeEvent } from 'react'
import { miniActionSx } from './miniActionSx'

type SourceImageInputProps = {
  fileName?: string
  onSelectFile: (file: File) => void
  onClear?: () => void
}

export function SourceImageInput({ fileName, onSelectFile, onClear }: SourceImageInputProps) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
      <Typography noWrap sx={fileName ? { fontSize: 13, color: '#d6dee8' } : sectionLabelSx}>
        {fileName ?? 'Source image'}
      </Typography>
      {onClear && <Button onClick={onClear} sx={{ ...miniActionSx, flexShrink: 0 }}>Change image</Button>}
      <Button component="label" startIcon={<UploadIcon />} sx={{ ...miniActionSx, flexShrink: 0 }}>
        Upload new image
        <Box
          component="input"
          hidden
          type="file"
          accept=".png,image/png"
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            const file = event.target.files?.[0]
            if (file) onSelectFile(file)
            // Otherwise the same file could not be chosen again after an error.
            event.target.value = ''
          }}
        />
      </Button>
    </Box>
  )
}
