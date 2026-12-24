import UploadIcon from '@mui/icons-material/UploadFileOutlined'
import { Box, Button } from '@mui/material'
import type { ChangeEvent } from 'react'
import { miniActionSx } from '../../../components/miniActionSx'

export function UploadImageButton({ onSelectFile }: { onSelectFile: (file: File) => void }) {
  return (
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
  )
}
