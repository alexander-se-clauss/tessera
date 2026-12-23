import type { MaskPreset } from '../collisionMask'

export function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export function presetLabel(preset: MaskPreset) {
  if (preset === 'top') return 'Top half'
  if (preset === 'bottom') return 'Bottom half'
  if (preset === 'cornerTl') return 'Corner top left'
  if (preset === 'cornerTr') return 'Corner top right'
  if (preset === 'cornerBl') return 'Corner bottom left'
  if (preset === 'cornerBr') return 'Corner bottom right'
  if (preset === 'notCornerTl') return 'Without top left corner'
  if (preset === 'notCornerTr') return 'Without top right corner'
  if (preset === 'notCornerBl') return 'Without bottom left corner'
  if (preset === 'notCornerBr') return 'Without bottom right corner'
  if (preset === 'custom') return 'Custom'
  if (preset === 'full') return 'Full'
  if (preset === 'left') return 'Left half'
  if (preset === 'right') return 'Right half'
  if (preset === 'center') return 'Center block'
  return capitalize(preset)
}
