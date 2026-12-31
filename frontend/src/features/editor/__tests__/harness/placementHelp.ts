import { act } from 'react'
import { required } from './elements'

export async function readPlacementHelp(label: string) {
  const selector = `[aria-label="About ${label}"]`
  const button = required(document.querySelector<HTMLButtonElement>(`button${selector}`), label)
  await act(async () => button.click())
  const dialog = required(document.querySelector(`[role="dialog"]${selector}`), label)
  const detail = dialog.textContent
  await act(async () => { dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
  return detail
}
