import { useEffect, useEffectEvent, useState } from 'react'
import type { PlayerConfig } from '../../model/types'
import { configToForm, defaultPlayerForm, fallbackSpeed, type PlayerConfigForm } from './playerConfigForm'
import type { SpriteOption } from './types'

/** Fills the form when the dialog opens. After that, only the user changes it. */
export function usePlayerConfigForm(open: boolean, config: PlayerConfig | null, sprites: SpriteOption[]) {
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

  function changeForm(changes: Partial<PlayerConfigForm>) {
    setForm(previous => ({ ...previous, ...changes }))
  }

  return { form, changeForm }
}
