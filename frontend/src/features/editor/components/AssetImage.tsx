import { Box } from '@mui/material'

type Props = {
  imageUrl: string
  alt: string
  imageWidth: number
  imageHeight: number
  zoom: number
  gridW: number
  gridH: number
  showGrid: boolean
  gridId?: string
  onError?: () => void
}

const GRID_COLOR = 'rgba(240,245,255,0.16)'

/** Inside the scaled image layer. Only complete cells are selectable, with one screen pixel per line. */
export function AssetImage({ imageUrl, alt, imageWidth, imageHeight, zoom, gridW, gridH, showGrid, gridId, onError }: Props) {
  return (
    <>
      <Box
        component="img" src={imageUrl} alt={alt} onError={onError}
        draggable={false} onDragStart={event => event.preventDefault()}
        sx={{ display: 'block', width: imageWidth, height: imageHeight, imageRendering: 'pixelated' }}
      />
      {showGrid && gridW > 0 && gridH > 0 && zoom > 0 && (
        <Box
          data-testid={gridId}
          sx={{
            position: 'absolute', left: 0, top: 0, pointerEvents: 'none',
            width: Math.floor(imageWidth / gridW) * gridW,
            height: Math.floor(imageHeight / gridH) * gridH,
            backgroundImage: `linear-gradient(${GRID_COLOR} ${1 / zoom}px, transparent 0), linear-gradient(90deg, ${GRID_COLOR} ${1 / zoom}px, transparent 0)`,
            backgroundSize: `${gridW}px ${gridH}px`,
          }}
        />
      )}
    </>
  )
}
