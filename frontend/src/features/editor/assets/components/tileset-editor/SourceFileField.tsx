import { Box, ButtonBase, Typography } from '@mui/material'
import type { ChangeEvent } from 'react'
import { EditorToolbarSegment } from '../../../components/EditorToolbar'

export function SourceFileField({ fileName, onSelectFile }: { fileName: string | null; onSelectFile: (file: File | null) => void }) {
  return (
    <EditorToolbarSegment width={220} sx={{ px: 0, overflow: 'hidden' }}>
      <ButtonBase component="label" sx={{ width: '100%', height: '100%', px: 1.5, justifyContent: 'flex-start', color: fileName ? '#d6dee8' : '#8f9baa' }}>
        <Typography noWrap component="span" sx={{ fontSize: 12 }}>{fileName ?? 'Choose PNG'}</Typography>
        <Box
          component="input"
          hidden
          type="file"
          accept=".png,image/png"
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            onSelectFile(event.target.files?.[0] ?? null)
            // Otherwise the same file could not be chosen again after an error.
            event.target.value = ''
          }}
        />
      </ButtonBase>
    </EditorToolbarSegment>
  )
}
