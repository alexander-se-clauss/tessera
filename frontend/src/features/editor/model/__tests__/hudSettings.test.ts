import { describe, expect, it } from 'vitest'
import { customHudSettings, type HudIcon, withHudIcon } from '../hudSettings'

const ICON: HudIcon = { spriteId: 30, frame: { col: 0, row: 0, spanX: 1, spanY: 1, offsetX: 0, offsetY: 0, duration: 100 } }

describe('customHudSettings', () => {
  it.each([
    ['nothing', {}],
    ['only missing values, as the server sends them', { icons: null, showHealth: null, showKeys: null, padCounters: null }],
    ['icons that were all restored', { icons: { rupee: null, bossKey: null } }],
  ])('is null for %s', (_name, settings) => {
    expect(customHudSettings(settings)).toBeNull()
  })

  it('keeps chosen icons and options, also if they are switched off', () => {
    expect(customHudSettings({ icons: { rupee: ICON, bossKey: null }, showKeys: false, showHealth: null }))
      .toEqual({ icons: { rupee: ICON }, showKeys: false })
  })
})

it('changes one icon and nothing else', () => {
  const settings = { icons: { rupee: ICON }, showKeys: false }
  expect(withHudIcon(settings, 'smallKey', ICON)).toEqual({ icons: { rupee: ICON, smallKey: ICON }, showKeys: false })
  expect(withHudIcon(settings, 'rupee', null)).toEqual({ icons: { rupee: null }, showKeys: false })
  expect(settings).toEqual({ icons: { rupee: ICON }, showKeys: false })
})
