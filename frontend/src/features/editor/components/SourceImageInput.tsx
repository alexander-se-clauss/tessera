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
      <Typography noWrap title={fileName} sx={fileName ? { fontSize: 13, color: '#d6dee8' } : sectionLabelSx}>
        {fileName ?? 'Source image'}
      </Typography>
      {onClear && <Button onClick={onClear} sx={{ ...miniActionSx, flexShrink: 0 }}>Change image</Button>}
      <UploadImageButton onSelectFile={onSelectFile} />
    </Box>
  )
}

export function UploadImageButton({ fileName, onSelectFile, fullWidth }: Pick<SourceImageInputProps, 'fileName' | 'onSelectFile'> & { fullWidth?: boolean }) {
  return (
    <Button component="label" fullWidth={fullWidth} title={fileName} aria-label={fileName ? `Replace image: ${fileName}` : undefined} startIcon={<UploadIcon />} sx={{ ...miniActionSx, flexShrink: 0 }}>
      <Typography component="span" variant="inherit" noWrap>{fileName ?? 'Upload new image'}</Typography>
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
  )
}
