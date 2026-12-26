import { Box, Button, ButtonBase, Typography } from '@mui/material'
import { useState } from 'react'
import { useListSourceImagesQuery } from '../../../tilesets'
import type { SourceImage } from '../../../model/types'
import { miniActionSx } from '../../../components/miniActionSx'
import { EmptySurface } from '../../../components/EmptySurface'
import { previewPatternSx } from './tilesetEditorStyles'

type SourceImageListProps = {
  projectId: number
  onSelect: (image: SourceImage) => void
}

/** All stored source images of the project, newest first. */
export function SourceImageList({ projectId, onSelect }: SourceImageListProps) {
  const { data: images, isError, refetch } = useListSourceImagesQuery(projectId, { skip: !projectId })

  if (isError && !images) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1.5 }}>
        <EmptySurface message="Could not load the images of this project." />
        <Button onClick={() => { void refetch() }} sx={miniActionSx}>Load again</Button>
      </Box>
    )
  }
  if (!images) return <EmptySurface message="Loading images…" />
  if (images.length === 0) return <EmptySurface message="No images yet. Upload a PNG to cut tiles from it." />

  return (
    <Box
      data-testid="source-images"
      sx={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(144px, 1fr))', alignContent: 'start', gap: 1.5 }}
    >
      {images.map((image) => <SourceImageCard key={image.id} image={image} onSelect={() => onSelect(image)} />)}
    </Box>
  )
}

function SourceImageCard({ image, onSelect }: { image: SourceImage; onSelect: () => void }) {
  const [hasFailed, setHasFailed] = useState(false)
  return (
    <ButtonBase
      aria-label={`Use ${image.fileName}`}
      onClick={onSelect}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        gap: 1,
        p: 1,
        minWidth: 0,
        borderRadius: '10px',
        textAlign: 'left',
        '&:hover, &.Mui-focusVisible': { bgcolor: 'rgba(255,255,255,0.045)' },
      }}
    >
      <Box sx={{ height: 96, borderRadius: '8px', overflow: 'hidden', display: 'grid', placeItems: 'center', ...previewPatternSx }}>
        {hasFailed ? (
          <Typography component="span" sx={{ fontSize: 11, color: '#667383' }}>No preview</Typography>
        ) : (
          <Box
            component="img"
            alt=""
            loading="lazy"
            src={image.imageUrl}
            onError={() => setHasFailed(true)}
            sx={{ width: '100%', height: 96, objectFit: 'contain', imageRendering: 'pixelated' }}
          />
        )}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography noWrap component="span" title={image.fileName} sx={{ display: 'block', fontSize: 12, color: '#d6dee8' }}>{image.fileName}</Typography>
        <Typography component="span" sx={{ display: 'block', fontSize: 11, color: '#667383' }}>{image.width} x {image.height} px</Typography>
      </Box>
    </ButtonBase>
  )
}
