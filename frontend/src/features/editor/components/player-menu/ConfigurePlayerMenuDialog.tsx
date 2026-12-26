import SaveRoundedIcon from '@mui/icons-material/SaveRounded'
import { Box, Button, Typography } from '@mui/material'
import { useMemo, useState } from 'react'
import { customHudSettings, HUD_ICON_NAMES, type HudIconName, type HudSettings, withHudIcon } from '../../model/hudSettings'
import type { Tileset } from '../../model/types'
import { drawHud, type HudValues } from '../../preview/engine/hud'
import { AppDialog } from '../AppDialog'
import { sectionLabelSx } from '../assetDialogStyles'
import { toSpriteOption } from '../configure-player/playerPreviewFrames'
import { SpriteIconDialog } from '../configure-player/SpriteIconDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx, dialogSecondaryButtonSx } from '../dialogButtonStyles'
import { HudIconRow } from './HudIconRow'
import { PixelCanvas } from './PixelCanvas'
import { useHudIconImages } from './useHudIconImages'

const LABELS: Record<HudIconName, string> = {
  fullHeart: 'Full heart', halfHeart: 'Half heart', emptyHeart: 'Empty heart', rupee: 'Rupee', smallKey: 'Small key', bossKey: 'Boss key',
}

/** Every icon can be seen. */
const SAMPLE: HudValues = { health: { currentHalfHearts: 5, maxHalfHearts: 8 }, rupees: 128, smallKeys: 2, hasBossKey: true, isDungeon: true }

type ConfigurePlayerMenuDialogProps = {
  open: boolean
  error: string | null
  isSaving: boolean
  /** The stored ones. Null for the built-in HUD. */
  settings: HudSettings | null
  sprites: Tileset[]
  /** Whether the sprites are loaded, so that a missing one was deleted. */
  areSpritesLoaded: boolean
  onClose: () => void
  onSave: (settings: HudSettings | null) => void
}

/** Changes the icons of the HUD. Everything is a draft until it is saved. */
export function ConfigurePlayerMenuDialog({ open, error, isSaving, settings, sprites, areSpritesLoaded, onClose, onSave }: ConfigurePlayerMenuDialogProps) {
  const [draft, setDraft] = useState<HudSettings>(settings ?? {})
  const [pickedName, setPickedName] = useState<HudIconName | null>(null)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    setPickedName(null)
    if (open) setDraft(settings ?? {})
  }

  const options = useMemo(() => sprites.map(toSpriteOption), [sprites])
  const definitions = useMemo(() => options.map(({ sprite }) => sprite), [options])
  const images = useHudIconImages(draft, definitions)
  const custom = customHudSettings(draft)

  return (
    <AppDialog
      open={open}
      onClose={onClose}
      error={error}
      title="Configure Player Menu"
      maxWidth="md"
      actions={
        <>
          <Button disabled={!custom} onClick={() => setDraft({})} sx={dialogSecondaryButtonSx}>Reset all</Button>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button onClick={onClose} sx={dialogCancelButtonSx}>Cancel</Button>
            <Button variant="contained" startIcon={<SaveRoundedIcon sx={{ fontSize: 16 }} />} disabled={isSaving} onClick={() => onSave(custom)} sx={dialogPrimaryButtonSx}>
              Save Changes
            </Button>
          </Box>
        </>
      }
    >
      <Box sx={{ display: 'flex', justifyContent: 'center', p: { xs: 1.5, sm: 3 }, flexShrink: 0, borderRadius: '16px', background: 'radial-gradient(circle at center, rgba(255,255,255,0.04), transparent 60%), rgba(4,8,12,0.45)' }}>
        <PixelCanvas
          label="Sample of the HUD"
          width={160}
          height={16}
          draw={(ctx) => drawHud(ctx, SAMPLE, images)}
          // Only whole multiples, so that all pixels have the same size.
          sx={{ width: { xs: 160, sm: 480, md: 640 }, height: { xs: 16, sm: 48, md: 64 } }}
        />
      </Box>

      <Typography component="h3" sx={{ ...sectionLabelSx, mt: 4, mb: 1.5 }}>Icons</Typography>
      {areSpritesLoaded && sprites.length === 0 && (
        <Typography sx={{ mb: 1.5, fontSize: 13, color: 'text.secondary', lineHeight: 1.5 }}>
          To use your own icons, import a sprite with Assets → Import Sprite… first.
        </Typography>
      )}
      <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none', display: 'grid', gridAutoFlow: { sm: 'column' }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, gridTemplateRows: { sm: 'repeat(3, auto)' }, gap: 1 }}>
        {HUD_ICON_NAMES.map((name) => {
          const spriteId = draft.icons?.[name]?.spriteId
          return (
            <HudIconRow
              key={name}
              name={name}
              label={LABELS[name]}
              images={images}
              isCustom={spriteId !== undefined}
              spriteName={options.find(({ id }) => id === spriteId)?.name ?? null}
              areSpritesLoaded={areSpritesLoaded}
              canChoose={sprites.length > 0}
              onChoose={() => setPickedName(name)}
              onRestore={() => setDraft((current) => withHudIcon(current, name, null))}
            />
          )
        })}
      </Box>

      {pickedName && (
        <SpriteIconDialog
          title={LABELS[pickedName]}
          emptyLabel="Use built-in icon"
          icon={draft.icons?.[pickedName] ?? null}
          sprites={options}
          onClose={() => setPickedName(null)}
          onChoose={(icon) => {
            setDraft((current) => withHudIcon(current, pickedName, icon))
            setPickedName(null)
          }}
        />
      )}
    </AppDialog>
  )
}
