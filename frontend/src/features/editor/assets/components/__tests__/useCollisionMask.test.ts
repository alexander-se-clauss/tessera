// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { deriveHitboxFromMask, emptyMask, MASK_PRESETS, presetCollisionMask } from '../collisionMask'
import { createGroupDraft } from '../groupEdits'
import { useCollisionMask } from '../tileset-editor/useCollisionMask'
import type { TileOverride } from '../types'

/** The hook with settings that change like in the dialog: each update is merged into them. */
async function renderMask(saved: TileOverride = {}) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const group = createGroupDraft('ground', 'Ground', 'floor', 1, 1)
  const root = createRoot(document.createElement('div'))
  let settings = saved
  let current: ReturnType<typeof useCollisionMask>

  function Probe({ activeOverride, selectedTileId }: { activeOverride: TileOverride; selectedTileId: number }) {
    const result = useCollisionMask({
      activeOverride, activeGroup: group, selectedTileId, effectiveType: 'floor', effectiveSolid: Boolean(activeOverride.solid), tileWidth: 16, tileHeight: 16,
      onUpdateTileOverride: (_tileId, _groupId, updates) => { settings = { ...settings, ...updates } },
    })
    // Hands the latest result to the test.
    current = result
    return null
  }

  const show = (activeOverride = settings, selectedTileId = 1) => act(async () => root.render(createElement(Probe, { activeOverride, selectedTileId })))
  onTestFinished(async () => {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  })
  await show()
  return {
    show,
    settings: () => settings,
    result: () => current,
    async change(action: (hook: ReturnType<typeof useCollisionMask>) => void) {
      await act(async () => action(current))
      await show()
    },
  }
}

describe('useCollisionMask', () => {
  it.each(MASK_PRESETS.filter((preset) => preset !== 'custom'))('saves the preset "%s" and recognizes it when the tile is selected again', async (preset) => {
    const { change, result, settings, show } = await renderMask()
    const mask = presetCollisionMask(preset)
    await change((hook) => hook.applyPreset(preset))
    expect(settings()).toEqual({ solid: true, collisionMask: mask, hitbox: deriveHitboxFromMask(mask, 16, 16) })

    await show({}, 2)
    expect([result().collisionMode, result().selectedPreset]).toEqual(['nonSolid', 'full'])
    await show()
    expect([result().collisionMode, result().selectedPreset, result().mask]).toEqual(['custom', preset, mask])
  })

  it('shows a mask as "custom" that is like no preset', async () => {
    const mask = emptyMask()
    mask[3][4] = true
    const { result } = await renderMask({ solid: true, collisionMask: mask })
    expect(result().selectedPreset).toBe('custom')
  })

  it('reads a saved mask that is smaller than 16x16, and saves it in full size', async () => {
    const { change, result, settings } = await renderMask({ solid: true, collisionMask: [[true]] })
    expect(result().collisionMode).toBe('custom')
    await change((hook) => hook.applyRectangle(14, 12, 14, 12, 'fill'))
    const mask = emptyMask()
    mask[0][0] = true
    mask[12][14] = true
    expect(settings()).toEqual({ solid: true, collisionMask: mask, hitbox: { offsetX: 0, offsetY: 0, width: 15, height: 13 } })
  })
})
