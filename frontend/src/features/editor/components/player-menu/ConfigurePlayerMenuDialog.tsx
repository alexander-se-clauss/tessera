import SaveRoundedIcon from '@mui/icons-material/SaveRounded'
import { Box, Button, Typography } from '@mui/material'
import { useMemo, useState } from 'react'
import { customHudSettings, HUD_ICON_NAMES, type HudIconName, hudOptions, type HudSettings, withHudIcon } from '../../model/hudSettings'
import type { Tileset } from '../../model/types'
import { AppDialog } from '../AppDialog'
import { sectionLabelSx } from '../assetDialogStyles'
import { toSpriteOption } from '../actor-settings/spriteOptions'
import { SpriteIconDialog } from '../configure-player/SpriteIconDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx, dialogSecondaryButtonSx } from '../dialogButtonStyles'
import { HudArtContext } from '../hudArt'
import { HudIconRow } from './HudIconRow'
import { HudOptionSwitches } from './HudOptionSwitches'
import { HudSample } from './HudSample'
import { useHudIconImages } from './useHudIconImages'

const LABELS: Record<HudIconName, string> = {
  fullHeart: 'Full heart', halfHeart: 'Half heart', emptyHeart: 'Empty heart', rupee: 'Rupee', smallKey: 'Small key', bossKey: 'Boss key',
}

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

/** Changes the look of the HUD. Everything is a draft until it is saved. */
export function ConfigurePlayerMenuDialog({ open, error, isSaving, settings, sprites, areSpritesLoaded, onClose, onSave }: ConfigurePlayerMenuDialogProps) {
  const [draft, setDraft] = useState<HudSettings>(settings ?? {})
  const [pickedName, setPickedName] = useState<HudIconName | null>(null)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    setPickedName(null)
    if (open) setDraft(settings ?? {})
  }

  const spriteOptions = useMemo(() => sprites.map(toSpriteOption), [sprites])
  const definitions = useMemo(() => spriteOptions.map(({ sprite }) => sprite), [spriteOptions])
  const images = useHudIconImages(draft, definitions)
  const options = hudOptions(draft)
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
      <HudSample icons={images} options={options} />

      <Typography component="h3" sx={{ ...sectionLabelSx, mt: 4, mb: 1 }}>Display</Typography>
      {/* The icons of the draft, not the stored ones. */}
      <HudArtContext value={images}>
        <HudOptionSwitches options={options} onChange={(name, value) => setDraft((current) => ({ ...current, [name]: value }))} />
      </HudArtContext>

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
              spriteName={spriteOptions.find(({ id }) => id === spriteId)?.name ?? null}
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
          sprites={spriteOptions}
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
