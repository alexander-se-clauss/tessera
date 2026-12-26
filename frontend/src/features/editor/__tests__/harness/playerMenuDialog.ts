import { act } from 'react'
import { vi } from 'vitest'
import type { HudSettings } from '../../model/hudSettings'
import { HUD_REGIONS } from '../../preview/engine/hud'
import { pixelCanvas } from '../../preview/engine/__tests__/harness/pixelCanvas'
import { stubCanvas } from './canvasStub'
import { required } from './elements'
import { HERO_ID } from './fixtures'
import { renderEditor } from './renderEditor'
import { createSpriteDialogDriver, makeFrame, makeSprite, makeState, setHero } from './spriteDialog'

export const SAVE_HUD = 'PUT /api/projects/1/hud-settings'
export const RESET_HUD = 'DELETE /api/projects/1/hud-settings'

export const heroIcon = (x: number, y: number) => ({ spriteId: HERO_ID, frame: makeFrame(x, y) })

/** Opens "Configure Player Menu" of a project with these settings. */
export async function openPlayerMenu({ settings = null, hasSprites = true }: { settings?: HudSettings | null; hasSprites?: boolean } = {}) {
  const app = await renderEditor({
    data: (data) => {
      data.projects[0].hudSettings = settings
      if (hasSprites) setHero(data, makeSprite(HERO_ID, 'Hero', [makeState('idle', [makeFrame(0, 0)])]))
      else {
        data.projects[0].playerConfig = null
        data.tilesets = data.tilesets.filter(({ assetType }) => assetType !== 'character')
      }
    },
  })
  stubCanvas()
  // The sample keeps its pixels. Every other canvas is drawn by the stub.
  const canvases = vi.mocked(HTMLCanvasElement.prototype.getContext)
  const drawStub = canvases.getMockImplementation() as (this: HTMLCanvasElement, type: string) => RenderingContext | null
  let sample = pixelCanvas(160, 16)
  canvases.mockImplementation(function (this: HTMLCanvasElement, type: string) {
    if (this.getAttribute('aria-label') !== 'Sample of the HUD') return drawStub.call(this, type)
    sample = pixelCanvas(160, 16)
    return Object.assign(sample.ctx, { clearRect: () => {} })
  } as typeof HTMLCanvasElement.prototype.getContext)

  const { editor } = app
  const open = async () => {
    await editor.openMenu('Player', 'Configure Player Menu…')
    await editor.wait(500)
  }
  await open()
  const dialog = () => required(document.querySelector('[role="dialog"]'), 'dialog')

  const labels = () => [...dialog().querySelectorAll('label')]
  const switchOf = (label: string) => required(labels().find(({ textContent }) => textContent === label)?.querySelector('input'), `switch "${label}"`)

  return {
    ...app,
    open,
    dialog,
    sample: () => sample,
    /** Names of the parts of the HUD that show a custom icon in the sample. */
    customIcons: () => [...new Set(sample.images.map(({ x, y }) => (
      required(Object.entries(HUD_REGIONS).find(([, region]) => x >= region.x && x < region.x + region.width && y >= region.y && y < region.y + region.height), 'region')[0]
    )))],
    /** The name and the origin of each icon, e.g. "Rupee: Built-in". */
    rows: () => [...dialog().querySelectorAll('li')].map((row) => [...row.querySelectorAll('p')].map(({ textContent }) => textContent).join(': ')),
    /** Picks the 16×16 px frame at this position of the sheet of "Hero". */
    choose: async (name: string, position: [number, number]) => {
      await editor.clickButton(`Choose ${name}`)
      await editor.wait(500)
      await createSpriteDialogDriver(editor).clickSheet(position)
      await editor.clickButton('Use icon')
      await editor.wait(500)
    },
    toggle: (label: string) => act(async () => { switchOf(label).click() }),
    switches: () => Object.fromEntries(labels().map((label) => [label.textContent, label.querySelector('input')!.checked])),
    save: async () => {
      await editor.clickButton('Save Changes')
      await editor.wait(500)
    },
  }
}
