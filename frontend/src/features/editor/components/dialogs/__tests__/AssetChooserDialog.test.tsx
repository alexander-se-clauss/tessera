// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, onTestFinished, vi } from 'vitest'
import { stubCanvas } from '../../../__tests__/harness/canvasStub'
import { required } from '../../../__tests__/harness/elements'
import { makeComposedTileset, makeTileset } from '../../../__tests__/harness/fixtures'
import { makeFrame, makeSprite, makeState } from '../../../__tests__/harness/spriteDialog'
import type { Tileset } from '../../../model/types'
import { AssetChooserDialog } from '../AssetChooserDialog'

const SHEET = '/assets/shared.png'
const onSheet = (sprite: Tileset): Tileset => ({ ...sprite, imageUrl: SHEET })
const GUARD = onSheet(makeSprite(41, 'Guard', [makeState('idle_up', [makeFrame(0, 0)]), makeState('idle_down', [makeFrame(16, 0), makeFrame(32, 0)])]))
const WITCH = onSheet(makeSprite(42, 'Witch', [makeState('walk_down', [makeFrame(0, 16)]), makeState('idle_down', [makeFrame(48, 16)])]))

async function open(assetType: 'environment' | 'character') {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const canvas = stubCanvas()
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  onTestFinished(async () => {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
    document.body.replaceChildren()
  })
  const row = (name: string) => required([...document.querySelectorAll('li')].find((item) => item.textContent?.startsWith(name)), `row "${name}"`)
  return {
    row,
    show: (assets: Tileset[]) => act(async () => root.render(
      <AssetChooserDialog
        open assetType={assetType} environmentTilesets={assetType === 'environment' ? assets : []} sprites={assetType === 'character' ? assets : []}
        activeTilesetId={null} onClose={() => {}} onEditTileset={() => {}} onEditSprite={() => {}}
      />,
    )),
    /** What the canvas of a row shows. */
    picture: (name: string) => {
      const element = row(name).querySelector('canvas')
      return element && canvas.sectionsOn(element)
    },
  }
}

it('TESS-475: shows the front-facing idle frame of each sprite, also on a shared sheet', async () => {
  const dialog = await open('character')
  await dialog.show([GUARD, WITCH])
  expect(dialog.picture('Guard')).toBe(`${SHEET} 16,0 16x16`)
  expect(dialog.picture('Witch')).toBe(`${SHEET} 48,16 16x16`)

  await dialog.show([onSheet(makeSprite(41, 'Guard', [makeState('idle_down', [makeFrame(32, 16)])])), WITCH])
  expect(dialog.picture('Guard')).toBe(`${SHEET} 32,16 16x16`)
})

it('TESS-475: hides the pictures from screen readers, which already read the names', async () => {
  const dialog = await open('character')
  await dialog.show([GUARD, makeSprite(43, 'Empty', [])])
  for (const name of ['Guard', 'Empty']) expect(dialog.row(name).querySelector('canvas')!.closest('[aria-hidden="true"]')).not.toBeNull()
  expect(dialog.row('Empty').textContent).toBe('EmptyCharacter sprite')
})

it('TESS-475: shows the first tile of each tileset, or only the name without one', async () => {
  const dialog = await open('environment')
  await dialog.show([makeTileset(10, 'Terrain', 2), makeComposedTileset(11, 'Houses', ['3,1', '2,0', '4,0'], []), makeTileset(12, 'Nothing', 0)])
  expect(dialog.row('Terrain').querySelector('img')!.getAttribute('src')).toBe('/assets/10-0.png')
  expect(dialog.row('Terrain').querySelector('img')!.alt).toBe('')
  expect(dialog.picture('Houses')).toBe('/assets/11.png 32,0 16x16')
  expect(dialog.row('Nothing').querySelector('img, canvas')).toBeNull()
})

it('TESS-528: tells character and effect sprites apart', async () => {
  const dialog = await open('character')
  await dialog.show([GUARD, makeSprite(44, 'Puff', [makeState('burst', [makeFrame(0, 0)])], { category: 'effect' })])
  expect([dialog.row('Guard').textContent, dialog.row('Puff').textContent]).toEqual(['GuardCharacter sprite', 'PuffEffect sprite'])
})
