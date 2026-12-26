import { useEffect, useEffectEvent, useState } from 'react'
import { emptyEquipment, emptyLoadout, type Equipment, type Loadout } from '../../model/equipment'
import type { PlayerConfig } from '../../model/types'
import { fallbackSpeed } from '../actor-settings/actorForm'
import { configToForm, defaultPlayerForm, type PlayerConfigForm } from './playerConfigForm'
import { type PlayerDraft, storedPlayer, type StoredPlayer } from './playerDraft'
import type { SpriteOption } from '../actor-settings/types'

type UsePlayerDraftOptions = {
  open: boolean
  config: PlayerConfig | null
  equipment: Equipment | null | undefined
  sprites: SpriteOption[]
  importedSpriteId?: number
}

/** Fills the draft when the dialog opens. After that, only the user changes it, also by importing a sprite. */
export function usePlayerDraft({ open, config, equipment, sprites, importedSpriteId }: UsePlayerDraftOptions) {
  const [draft, setDraft] = useState<PlayerDraft>(() => ({
    form: { ...defaultPlayerForm(), moveSpeed: String(fallbackSpeed) }, equipment: emptyEquipment, loadout: emptyLoadout,
  }))
  const [stored, setStored] = useState<StoredPlayer>(() => storedPlayer(null, null))
  const firstSpriteId = sprites[0]?.id

  const fillDraft = useEffectEvent(() => {
    const current = storedPlayer(config, equipment)
    setStored(current)
    setDraft({ form: config ? configToForm(config) : defaultPlayerForm(firstSpriteId), ...current })
  })

  useEffect(() => {
    if (open) fillDraft()
  }, [open])

  function changeForm(changes: Partial<PlayerConfigForm>) {
    setDraft((previous) => ({ ...previous, form: { ...previous.form, ...changes } }))
  }

  // The sprites can arrive after the dialog was opened.
  useEffect(() => {
    if (firstSpriteId === undefined) return
    setDraft((previous) => (previous.form.spriteId === '' ? { ...previous, form: { ...previous.form, spriteId: firstSpriteId } } : previous))
  }, [firstSpriteId])

  // The list is loaded again after the import.
  const isImported = importedSpriteId !== undefined && sprites.some((sprite) => sprite.id === importedSpriteId)
  useEffect(() => {
    if (isImported) setDraft((previous) => ({ ...previous, form: { ...previous.form, spriteId: importedSpriteId } }))
  }, [isImported, importedSpriteId])

  return {
    draft,
    stored,
    changeForm,
    changeDraft: (change: (draft: PlayerDraft) => PlayerDraft) => setDraft(change),
    changeLoadout: (change: (loadout: Loadout) => Loadout) => setDraft((previous) => ({ ...previous, loadout: change(previous.loadout) })),
  }
}
