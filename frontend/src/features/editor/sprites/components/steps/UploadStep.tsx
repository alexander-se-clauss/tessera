import { inspectorFieldSx, inspectorSx, previewPatternSx } from '../../../components/assetDialogStyles'
import { dialogSecondaryButtonSx } from '../../../components/dialogButtonStyles'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import ImageIcon from '@mui/icons-material/Image'
import { Box, Button, TextField, Typography } from '@mui/material'
import { useEffect, useRef, useState } from 'react'
import { useNumberField } from '../../hooks/useNumberField'
import type { UploadProblems } from '../../model/spriteDraft'

type UploadStepProps = {
  projectName: string
  spriteName: string
  setSpriteName: (name: string) => void
  baseFrameWidth: number
  setBaseFrameWidth: (w: number) => void
  baseFrameHeight: number
  setBaseFrameHeight: (h: number) => void
  file: File | null
  onChooseFile: (file: File | null) => void
  imageUrl: string
  imageNaturalWidth: number
  imageNaturalHeight: number
  problems: UploadProblems
}

export function UploadStep({
  projectName,
  spriteName,
  setSpriteName,
  baseFrameWidth,
  setBaseFrameWidth,
  baseFrameHeight,
  setBaseFrameHeight,
  file,
  onChooseFile,
  imageUrl,
  imageNaturalWidth,
  imageNaturalHeight,
  problems,
}: UploadStepProps) {
  const previewRef = useRef<HTMLDivElement | null>(null)
  // `problems` reports values above the maximum, so they are not changed here.
  const widthField = useNumberField({ value: baseFrameWidth, min: 1, onChange: setBaseFrameWidth })
  const heightField = useNumberField({ value: baseFrameHeight, min: 1, onChange: setBaseFrameHeight })
  const [previewScale, setPreviewScale] = useState(1)
  const columns =
    imageNaturalWidth > 0 && baseFrameWidth > 0
      ? Math.max(1, Math.floor(imageNaturalWidth / baseFrameWidth))
      : 0
  const rows =
    imageNaturalHeight > 0 && baseFrameHeight > 0
      ? Math.max(1, Math.floor(imageNaturalHeight / baseFrameHeight))
      : 0

  useEffect(() => {
    if (!imageUrl || !previewRef.current || imageNaturalWidth === 0 || imageNaturalHeight === 0) {
      setPreviewScale(1)
      return
    }

    const updateScale = () => {
      const container = previewRef.current
      if (!container) { return }
      const maxWidth = container.clientWidth * 0.9
      const maxHeight = container.clientHeight * 0.9
      const scale = Math.min(maxWidth / imageNaturalWidth, maxHeight / imageNaturalHeight, 1)
      setPreviewScale(scale)
    }

    updateScale()
    const observer = new ResizeObserver(updateScale)
    observer.observe(previewRef.current)
    return () => observer.disconnect()
  }, [imageNaturalHeight, imageNaturalWidth, imageUrl])

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: '280px minmax(0, 1fr)',
        gap: 2,
        flex: 1,
        minHeight: 0,
        height: '100%',
        overflow: 'hidden',
      }}
    >
      {/* Left: form */}
      <Box sx={{ ...inspectorSx, gap: 2 }}>
        <TextField
          label="Project"
          value={projectName}
          variant="standard"
          slotProps={{ input: { readOnly: true } }}
          sx={{ ...inspectorFieldSx, '& .MuiInputBase-input': { color: '#8b949e', fontSize: 14 } }}
        />
        <TextField
          label="Sprite name"
          placeholder="Sprite name"
          variant="standard"
          value={spriteName}
          onChange={(event) => setSpriteName(event.target.value)}
          error={Boolean(problems.spriteName)}
          helperText={problems.spriteName}
          sx={inspectorFieldSx}
        />
        <Box>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
            <TextField
              label="Frame width"
              type="number"
              variant="standard"
              {...widthField.inputProps}
              error={Boolean(problems.baseFrameWidth)}
              helperText={problems.baseFrameWidth}
              slotProps={{ htmlInput: { min: 1 } }}
              sx={inspectorFieldSx}
            />
            <TextField
              label="Frame height"
              type="number"
              variant="standard"
              {...heightField.inputProps}
              error={Boolean(problems.baseFrameHeight)}
              helperText={problems.baseFrameHeight}
              slotProps={{ htmlInput: { min: 1 } }}
              sx={inspectorFieldSx}
            />
          </Box>
          <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 1 }}>
            Size of the grid and of a frame selected with one click. Dragging selects frames of any size.
          </Typography>
        </Box>
        <Button
          component="label"
          variant="outlined"
          fullWidth
          startIcon={file ? <CheckCircleIcon sx={{ fontSize: 16, color: '#3d8a4e' }} /> : undefined}
          sx={{ ...dialogSecondaryButtonSx, minWidth: 0, textTransform: 'none' }}
        >
          <Typography component="span" noWrap sx={{ fontSize: 14 }}>{file ? file.name : 'Choose PNG'}</Typography>
          <Box
            component="input"
            hidden
            type="file"
            accept=".png,image/png"
            onChange={(event) => onChooseFile(event.target.files?.[0] ?? null)}
          />
        </Button>
        {problems.image && (
          <Typography role="alert" sx={{ fontSize: 12, mt: -1.5, color: 'error.main' }}>{problems.image}</Typography>
        )}
      </Box>

      {/* Right: preview */}
      <Box
        ref={previewRef}
        sx={{
          flex: 1,
          ...previewPatternSx,
          borderRadius: '16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          overflow: 'hidden',
          p: 3,
        }}
      >
        {!imageUrl ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1.5, opacity: 0.85 }}>
            <ImageIcon sx={{ fontSize: 48, color: '#6a737d' }} />
            <Typography sx={{ fontSize: 13, lineHeight: 1.45, color: '#6a737d' }}>Upload a PNG to preview</Typography>
          </Box>
        ) : (
          <Box
            sx={{
              position: 'relative',
              width: imageNaturalWidth,
              height: imageNaturalHeight,
              transform: `scale(${previewScale})`,
              transformOrigin: 'center center',
              flexShrink: 0,
            }}
          >
            <Box
              component="img"
              src={imageUrl}
              alt=""
              sx={{
                display: 'block',
                width: imageNaturalWidth,
                height: imageNaturalHeight,
                imageRendering: 'pixelated',
              }}
            />
            <Box
              sx={{
                position: 'absolute',
                inset: 0,
                pointerEvents: 'none',
                backgroundImage: `
                  repeating-linear-gradient(to right, rgba(56,139,253,0.25) 0 1px, transparent 1px 100%),
                  repeating-linear-gradient(to bottom, rgba(56,139,253,0.25) 0 1px, transparent 1px 100%)
                `,
                backgroundSize: `${baseFrameWidth}px ${baseFrameHeight}px`,
              }}
            />
          </Box>
        )}

        {imageUrl && (
          <Box
            sx={{
              position: 'absolute',
              bottom: 12,
              left: 12,
              px: 1.5,
              py: 1,
              background: 'rgba(0,0,0,0.55)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              gap: 2,
              borderRadius: '12px',
            }}
          >
            <Typography sx={{ fontSize: 11, color: '#8b949e' }}>
              Sheet: {imageNaturalWidth}×{imageNaturalHeight}px
            </Typography>
            <Typography sx={{ fontSize: 11, color: '#8b949e' }}>
              Grid: {baseFrameWidth}×{baseFrameHeight}
            </Typography>
            <Typography sx={{ fontSize: 11, color: '#8b949e' }}>
              Cells: {columns}×{rows} = {columns * rows}
            </Typography>
          </Box>
        )}
      </Box>
    </Box>
  )
}
