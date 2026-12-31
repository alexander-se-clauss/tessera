// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, onTestFinished, vi } from 'vitest'
import { stubCanvas } from '../../__tests__/harness/canvasStub'
import { makeFrame, makeSprite } from '../../__tests__/harness/spriteDialog'
import { GAMEPLAY_ITEM_OPTIONS, type ItemRef } from '../../model/gameplayItems'
import type { Item } from '../../model/equipment'
import type { HudIconImages } from '../../preview/engine/hudIcons'
import { toSpriteOptions } from '../actor-settings/spriteOptions'
import { GameItemIcon, ItemTypeLabel } from '../GameItemIcon'
import { HudArtContext } from '../hudArt'

const SPRITES = [toSpriteOptions([makeSprite(30, 'Hero', [])])[0]]
const sword = (x: number): Item => ({ id: 'sword', name: 'Sword', icon: { spriteId: 30, frame: makeFrame(x, 0) }, actionSetId: null })

function setup() {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const canvas = stubCanvas()
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  onTestFinished(async () => {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  })
  return {
    host,
    show: (item: ItemRef, { items = [], art = {}, size }: { items?: Item[]; art?: HudIconImages; size?: number } = {}) => act(async () => root.render(
      <HudArtContext value={art}><GameItemIcon item={item} projectItems={{ items, sprites: SPRITES }} size={size} /></HudArtContext>,
    )),
    showOptions: () => act(async () => root.render(GAMEPLAY_ITEM_OPTIONS.map((option) => <p key={option.value}><ItemTypeLabel option={option} /></p>))),
    /** The part of an image that is shown. Drawn art is no image. */
    picture: () => canvas.sectionsOn(host.querySelector('canvas')!),
  }
}

/** An icon of the project, cut out of a sheet. */
function customIcon(x: number): HTMLCanvasElement {
  const icon = document.createElement('canvas')
  const image = document.createElement('img')
  image.setAttribute('src', '/assets/icons.png')
  icon.getContext('2d')!.drawImage(image, x, 0, 8, 8, 0, 0, 8, 8)
  return icon
}

it('TESS-475: uses the icons that the project has chosen for the HUD, and new ones at once', async () => {
  const icon = setup()
  await icon.show({ itemType: 'rupee' })
  expect(icon.picture()).toBe('')
  await icon.show({ itemType: 'rupee' }, { art: { rupee: customIcon(8) } })
  expect(icon.picture()).toBe('/assets/icons.png 8,0 8x8')
  await icon.show({ itemType: 'rupee' }, { art: { rupee: customIcon(24) } })
  expect(icon.picture()).toBe('/assets/icons.png 24,0 8x8')
  await icon.show({ itemType: 'heart' }, { art: { rupee: customIcon(24) } })
  expect(icon.picture()).toBe('')
})

it('TESS-475: shows the icon of an item of the project and its change, but not for a quest item with its ID', async () => {
  const icon = setup()
  await icon.show({ itemType: 'equipment', itemId: 'sword' }, { items: [sword(16)] })
  expect(icon.picture()).toBe('/assets/30.png 16,0 16x16')
  await icon.show({ itemType: 'equipment', itemId: 'sword' }, { items: [sword(32)] })
  expect(icon.picture()).toBe('/assets/30.png 32,0 16x16')
  await icon.show({ itemType: 'custom', itemId: 'sword' }, { items: [sword(32)] })
  expect(icon.host.querySelector('[data-testid="Inventory2OutlinedIcon"]')).not.toBeNull()
})

it('TESS-475: shows a symbol for a deleted item, and nothing for an unknown type', async () => {
  const icon = setup()
  await icon.show({ itemType: 'equipment', itemId: 'gone' }, { items: [sword(16)] })
  expect(icon.host.querySelector('[data-testid="CategoryOutlinedIcon"]')).not.toBeNull()
  await icon.show({ itemType: 'something' })
  expect(icon.host.childElementCount).toBe(0)
})

it('TESS-475: has a picture for every type of item, and its name is only the label', async () => {
  const icon = setup()
  await icon.showOptions()
  const options = [...icon.host.querySelectorAll('p')]
  expect(options.map(({ textContent }) => textContent)).toEqual(GAMEPLAY_ITEM_OPTIONS.map(({ label }) => label))
  for (const option of options) expect(option.querySelector('[aria-hidden="true"] :is(canvas, svg)'), option.textContent!).not.toBeNull()
})
