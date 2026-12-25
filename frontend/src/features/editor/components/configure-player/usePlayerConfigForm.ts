import { useEffect, useEffectEvent, useState } from 'react'
import type { PlayerConfig } from '../../model/types'
import { configToForm, defaultPlayerForm, fallbackSpeed, type PlayerConfigForm } from './playerConfigForm'
import type { SpriteOption } from './types'

/** Fills the form when the dialog opens. After that, only the user changes it, also by importing a sprite. */
export function usePlayerConfigForm(open: boolean, config: PlayerConfig | null, sprites: SpriteOption[], importedSpriteId?: number) {
  const [form, setForm] = useState(() => ({ ...defaultPlayerForm(), moveSpeed: String(fallbackSpeed) }))
  const firstSpriteId = sprites[0]?.id

  const fillForm = useEffectEvent(() => {
    setForm(config ? configToForm(config) : defaultPlayerForm(firstSpriteId))
  })

  useEffect(() => {
    if (open) fillForm()
  }, [open])

  // The sprites can arrive after the dialog was opened.
  useEffect(() => {
    if (firstSpriteId === undefined) return
    setForm((previous) => (previous.spriteId === '' ? { ...previous, spriteId: firstSpriteId } : previous))
  }, [firstSpriteId])

  // The list is loaded again after the import.
  const isImported = importedSpriteId !== undefined && sprites.some((sprite) => sprite.id === importedSpriteId)
  useEffect(() => {
    if (isImported) setForm((previous) => ({ ...previous, spriteId: importedSpriteId }))
  }, [isImported, importedSpriteId])

  function changeForm(changes: Partial<PlayerConfigForm>) {
    setForm(previous => ({ ...previous, ...changes }))
  }

  return { form, changeForm }
}
