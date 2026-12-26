import AddIcon from '@mui/icons-material/Add'
import FitScreenIcon from '@mui/icons-material/FitScreen'
import GridOnIcon from '@mui/icons-material/GridOn'
import PanToolIcon from '@mui/icons-material/PanTool'
import RemoveIcon from '@mui/icons-material/Remove'
import { Box, Tooltip } from '@mui/material'
import type { ComponentProps, MouseEventHandler, ReactNode } from 'react'
import type { useCanvasViewport } from '../hooks/useCanvasViewport'
import { AssetImage } from './AssetImage'
import { previewPatternSx } from './assetDialogStyles'
import { EditorToolbar, EditorToolbarButton, EditorToolbarLabel } from './EditorToolbar'

type Props = Omit<ComponentProps<typeof AssetImage>, 'zoom' | 'showGrid'> & {
  viewport: ReturnType<typeof useCanvasViewport>
  isSnapping: boolean
  onChangeSnapping: (enabled: boolean) => void
  panMode: boolean
  onPan: () => void
  cursor: string
  picking?: boolean
  tools: ReactNode
  children: ReactNode
  floating?: ReactNode
  footer?: ReactNode
  onViewportDown?: MouseEventHandler<HTMLDivElement>
  onMouseUp?: MouseEventHandler<HTMLDivElement>
  onMouseLeave?: MouseEventHandler<HTMLDivElement>
  onImageDown?: MouseEventHandler<HTMLDivElement>
  onImageMove?: MouseEventHandler<HTMLDivElement>
  onImageClick?: MouseEventHandler<HTMLDivElement>
}

function Tool(props: ComponentProps<typeof EditorToolbarButton>) {
  return (
    <Tooltip title={props.label}>
      <Box sx={{ display: 'inline-flex' }}><EditorToolbarButton {...props} /></Box>
    </Tooltip>
  )
}

/** Image tools and selection overlays belong to the caller. Pan, zoom and grid geometry share one transform. */
export function AssetCanvas({
  viewport, isSnapping, onChangeSnapping, panMode, onPan, cursor, picking, tools, children, floating, footer,
  onViewportDown, onMouseUp, onMouseLeave, onImageDown, onImageMove, onImageClick, ...image
}: Props) {
  const { viewportRef, zoom, panX, panY, updateZoom, fitToView } = viewport
  return (
    <Box role="region" aria-label="Source image" sx={{ display: 'flex', flexDirection: 'column', gap: 2, width: '100%', minWidth: 0, minHeight: 0, flex: 1 }}>
      <EditorToolbar sx={{ alignSelf: 'center', maxWidth: '100%', overflowX: 'auto', flexShrink: 0, gap: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <Tool icon={<PanToolIcon />} label="Pan" active={panMode} onClick={onPan} />
          {tools}
        </Box>
        <Tool icon={<GridOnIcon />} label="Snap to grid" active={isSnapping} onClick={() => onChangeSnapping(!isSnapping)} />
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <Tool icon={<RemoveIcon />} label="Zoom out" onClick={() => updateZoom(zoom - 0.25)} />
          <EditorToolbarLabel text={`${Math.round(zoom * 100)}%`} width={60} />
          <Tool icon={<AddIcon />} label="Zoom in" onClick={() => updateZoom(zoom + 0.25)} />
          <Tool icon={<FitScreenIcon />} label="Fit to view" onClick={fitToView} />
        </Box>
      </EditorToolbar>
      <Box
        ref={viewportRef} onContextMenu={event => event.preventDefault()}
        onMouseDown={onViewportDown} onMouseUp={onMouseUp} onMouseLeave={onMouseLeave}
        sx={{
          width: '100%', flex: 1, minHeight: 0, overflow: 'hidden', position: 'relative', userSelect: 'none',
          cursor: onViewportDown ? cursor : undefined, ...previewPatternSx,
          ...(picking && { outline: '2px solid #5d9eff', outlineOffset: -2 }),
        }}
      >
        <Box
          onClick={onImageClick} onMouseDown={onImageDown} onMouseMove={onImageMove}
          sx={{
            position: 'absolute', left: panX, top: panY, width: image.imageWidth, height: image.imageHeight,
            transform: `scale(${zoom})`, transformOrigin: 'top left', cursor,
          }}
        >
          <AssetImage {...image} zoom={zoom} showGrid={isSnapping} />
          {children}
        </Box>
        {floating}
      </Box>
      {footer}
    </Box>
  )
}
