import { useEffect, useState } from 'react'
import type { PlayerConfig } from '../../model/types'
import { configToForm, defaultPlayerForm, fallbackSpeed, type PlayerConfigForm } from './playerConfigForm'
import type { SpriteOption } from './types'

export function usePlayerConfigForm(open: boolean, config: PlayerConfig | null, sprites: SpriteOption[]) {
  const [form, setForm] = useState(() => ({ ...defaultPlayerForm(), moveSpeed: String(fallbackSpeed) }))

  useEffect(() => {
    if (open) setForm(config ? configToForm(config) : defaultPlayerForm(sprites[0]?.id))
  }, [open, config, sprites])

  function changeForm(changes: Partial<PlayerConfigForm>) {
    setForm(previous => ({ ...previous, ...changes }))
  }

  return { form, changeForm }
}
