import { expect, it } from 'vitest'
import { makeSprite } from './harness/spriteDialog'
import { renderEditor } from './harness/renderEditor'

const route = 'DELETE /api/tilesets/81'

async function openSprites() {
  const result = await renderEditor({
    data: data => { data.tilesets.push(makeSprite(81, 'Guard', [])) },
  })
  await result.editor.openMenu('Assets', 'Edit Sprite…')
  return result
}

it('TESS-456: keeps the player sprite and deletes only the confirmed sprite', async () => {
  const { editor, api } = await openSprites()
  expect(editor.hasButton('Delete sprite Hero')).toBe(false)
  expect(document.body.textContent).toContain('Choose another player sprite')
  await editor.clickButton('Delete sprite Guard')
  expect(editor.openDialogs()).toContain('Delete “Guard”?')
  await editor.clickButton('Cancel')
  await editor.wait(500)
  expect(api.requests(route)).toHaveLength(0)
  await editor.clickButton('Delete sprite Guard')
  await editor.clickButton('Delete')
  await editor.wait(500)
  expect(api.requests(route)).toHaveLength(1)
  expect(editor.hasButton('Delete sprite Guard')).toBe(false)
  expect(document.body.textContent).toContain('Hero')
})

it.each([
  [409, 'Still used by enemy types: Archer, Scout.'],
  [409, 'Still used by NPCs on these maps: Village, Castle.'],
  [500, 'Check your connection and try again.'],
] as const)('TESS-456: keeps the sprite and explains a failed deletion (%i, %s)', async (status, message) => {
  const { editor, api } = await openSprites()
  api.when(route, { status, body: { message: status === 500 ? 'Internal error' : message } })
  await editor.clickButton('Delete sprite Guard')
  await editor.clickButton('Delete')
  await editor.wait(500)
  expect(document.body.textContent).toContain(message)
  await editor.clickButton('Cancel')
  await editor.wait(500)
  expect(editor.hasButton('Delete sprite Guard')).toBe(true)
})

it('TESS-456: does not offer deletion for environment tilesets', async () => {
  const { editor } = await renderEditor()
  await editor.openMenu('Assets', 'Edit Tileset…')
  expect(document.body.textContent).toContain('Terrain')
  expect(document.querySelector('[aria-label^="Delete sprite "]')).toBeNull()
})
