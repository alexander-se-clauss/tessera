import { Box } from '@mui/material'
import { AppDialog } from '../AppDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx } from '../dialogButtonStyles'
import SaveRoundedIcon from '@mui/icons-material/SaveRounded'
import { Button } from '@mui/material'
import { useMemo, useState } from 'react'
import type { PlayerConfig, Tileset } from '../../model/types'
import { toSpriteOption } from './playerPreviewFrames'
import { collisionErrors, formToConfig } from './playerConfigForm'
import { usePlayerConfigForm } from './usePlayerConfigForm'
import { MovementPreviewStrip } from './MovementPreviewStrip'
import { PlayerInspectorPanel } from './PlayerInspectorPanel'
import { PlayerPreviewPanel } from './PlayerPreviewPanel'

type ConfigurePlayerDialogProps = {
  open: boolean
  error: string | null
  sprites: Tileset[]
  currentConfig: PlayerConfig | null
  onClose: () => void
  onSave: (config: PlayerConfig) => void
}

export function ConfigurePlayerDialog({
  open,
  error,
  sprites,
  currentConfig,
  onClose,
  onSave,
}: ConfigurePlayerDialogProps) {
  const spriteOptions = useMemo(() => sprites.map(toSpriteOption), [sprites])
  const { form, changeForm } = usePlayerConfigForm(open, currentConfig, spriteOptions)
  const [showGrid, setShowGrid] = useState(true)
  const selectedSprite = spriteOptions.find(sprite => sprite.id === form.spriteId) ?? spriteOptions[0] ?? null
  const config = formToConfig(form, selectedSprite?.id ?? 0)
  const errors = collisionErrors(form)
  const canSave = form.spriteId !== '' && Boolean(selectedSprite) && Object.keys(errors).length === 0

  return (
    <AppDialog
      open={open}
      onClose={onClose}
      error={error}
      title="Configure Player"
      maxWidth={false}
      paperSx={{ width: 'min(1200px, calc(100vw - 48px))', maxWidth: 'none', maxHeight: '90vh' }}
      contentSx={{ p: '0 !important', overflow: 'hidden' }}
      actionsJustify="flex-end"
      actions={
        <>
          <Button onClick={onClose} sx={dialogCancelButtonSx}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!canSave}
            startIcon={<SaveRoundedIcon sx={{ fontSize: 16 }} />}
            onClick={() => {
              if (!selectedSprite) return
              onSave(config)
            }}
            sx={dialogPrimaryButtonSx}
          >
            Save Changes
          </Button>
        </>
      }
    >
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.38fr) minmax(380px, 0.92fr)' }, minHeight: 0, overflow: 'hidden', flex: 1 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0, px: 4, py: 3 }}>
          <PlayerPreviewPanel
            frame={selectedSprite?.previewFrame ?? null}
            collisionBox={config.collisionBox}
            showGrid={showGrid}
            onToggleGrid={() => setShowGrid((prev) => !prev)}
          />
          <MovementPreviewStrip
            frames={selectedSprite?.movementFrames ?? []}
            speed={config.moveSpeed}
          />
        </Box>

        <Box sx={{ minHeight: 0, overflowY: 'auto', px: 4, py: 3, borderLeft: { xs: 0, lg: '1px solid rgba(255,255,255,0.07)' } }}>
          <PlayerInspectorPanel sprites={spriteOptions} form={form} errors={errors} onChange={changeForm} />
        </Box>
      </Box>
    </AppDialog>
  )
}
