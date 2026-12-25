import { Box } from '@mui/material'
import { AppDialog } from '../AppDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx } from '../dialogButtonStyles'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import SaveRoundedIcon from '@mui/icons-material/SaveRounded'
import { Button } from '@mui/material'
import { useMemo, useState } from 'react'
import type { PlayerConfig, Tileset } from '../../model/types'
import { toSpriteOption } from './playerPreviewFrames'
import { collisionErrors, formToConfig } from './playerConfigForm'
import { usePlayerConfigForm } from './usePlayerConfigForm'
import { MissingSprite } from './MissingSprite'
import { MovementPreviewStrip } from './MovementPreviewStrip'
import { PlayerInspectorPanel } from './PlayerInspectorPanel'
import { PlayerPreviewPanel } from './PlayerPreviewPanel'

type ConfigurePlayerDialogProps = {
  open: boolean
  error: string | null
  sprites: Tileset[]
  /** Whether the sprites are loaded, so that an empty list means that there are none. */
  areSpritesLoaded: boolean
  /** Selected as soon as it is in the list. */
  importedSpriteId?: number
  currentConfig: PlayerConfig | null
  /** Whether the preview starts after saving. */
  startsPreview: boolean
  onImportSprite: () => void
  onClose: () => void
  onSave: (config: PlayerConfig) => void
}

export function ConfigurePlayerDialog({
  open,
  error,
  sprites,
  areSpritesLoaded,
  importedSpriteId,
  currentConfig,
  startsPreview,
  onImportSprite,
  onClose,
  onSave,
}: ConfigurePlayerDialogProps) {
  const spriteOptions = useMemo(() => sprites.map(toSpriteOption), [sprites])
  const { form, changeForm } = usePlayerConfigForm(open, currentConfig, spriteOptions, importedSpriteId)
  const [showGrid, setShowGrid] = useState(true)
  const selectedSprite = spriteOptions.find(sprite => sprite.id === form.spriteId) ?? null
  const config = formToConfig(form, selectedSprite?.id ?? 0)
  const errors = collisionErrors(form)
  const hasNoSprites = areSpritesLoaded && sprites.length === 0
  const canSave = selectedSprite !== null && Object.keys(errors).length === 0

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
          {!hasNoSprites && (
            <Button
              variant="contained"
              disabled={!canSave}
              startIcon={startsPreview ? <PlayArrowIcon sx={{ fontSize: 16 }} /> : <SaveRoundedIcon sx={{ fontSize: 16 }} />}
              onClick={() => {
                if (!selectedSprite) return
                onSave(config)
              }}
              sx={dialogPrimaryButtonSx}
            >
              {startsPreview ? 'Save and Play' : 'Save Changes'}
            </Button>
          )}
        </>
      }
    >
      {hasNoSprites ? <MissingSprite hasLostSprite={currentConfig !== null} onImport={onImportSprite} /> : (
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
      )}
    </AppDialog>
  )
}
