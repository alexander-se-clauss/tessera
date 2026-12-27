// @vitest-environment happy-dom
import { act } from 'react'
import { expect, it } from 'vitest'
import { editorApi } from '../api/editorApi'
import type { MapEvent, PlacedNpc } from '../model/types'
import { stubCanvas } from './harness/canvasStub'
import { LABELS, required } from './harness/elements'
import { HERO_ID, makeEvent, VILLAGE_ID } from './harness/fixtures'
import { AUTOSAVE_DELAY, renderEditor } from './harness/renderEditor'

const npc = (id: string, x: number, messageId: number | null = null): PlacedNpc => ({ id, spriteId: HERO_ID, x, y: 1, facing: 'down', messageId })
const message = (id: number, x: number, text: string, properties = {}) => makeEvent(id, x, 2, { type: 'message', properties: { text, ...properties } })

async function setup(npcs: PlacedNpc[], events: MapEvent[] = []) {
  const app = await renderEditor({ data: (data) => {
    data.maps.find(({ id }) => id === VILLAGE_ID)!.npcs = npcs
    data.events = events
  } })
  stubCanvas()
  const { api, editor, store } = app
  const openTab = async (tab: 'NPCs' | 'Events') => { await editor.selectTab(tab); await editor.selectTool('Select') }
  await openTab('NPCs')
  const says = () => required([...document.querySelectorAll(LABELS)].find(({ textContent }) => textContent === 'Says')?.parentElement, 'field "Says"')
  const select = () => required(says().querySelector('[role="combobox"]'), 'select')
  const open = () => act(async () => { select().dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })) })
  const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')]
  const save = () => editor.wait(AUTOSAVE_DELAY + 1000)
  return {
    ...app, openTab,
    says: () => select().textContent,
    hint: () => says().querySelector('p')?.textContent,
    options: async () => { await open(); return options().map(({ textContent }) => textContent) },
    choose: async (option: string) => {
      await open()
      await act(async () => { required(options().find(({ textContent }) => textContent === option), option).click() })
      await editor.wait(500)
    },
    /** What is stored after all saves. */
    stored: async () => {
      await save()
      return { links: api.storedMap(VILLAGE_ID).npcs.map(({ x, messageId }) => [x, messageId ?? null]), texts: api.data.events.map(({ properties }) => properties.text) }
    },
    reload: async () => {
      await save()
      await act(async () => { store.dispatch(editorApi.util.resetApiState()) })
      await editor.wait(1000)
    },
  }
}

it('TESS-463: an NPC gets a new message, and keeps it when it moves and after a reload', { timeout: 20_000 }, async () => {
  const { api, choose, editor, reload, says, stored } = await setup([npc('a', 0), npc('b', 2)])
  await editor.click([0, 1])
  expect(says()).toBe('Nothing')
  expect(document.body.textContent).not.toContain('talks with K')
  await choose('New message')
  await editor.typeInto('Text', 'Hello')
  expect(document.body.textContent).not.toContain('talks with K')
  await editor.drag([0, 1], [1, 1])
  expect((await stored()).texts).toEqual(['Hello'])
  const [event] = api.data.events
  expect(event).toMatchObject({ type: 'message', x: 0, y: 1, mapId: VILLAGE_ID })
  expect((await stored()).links).toEqual([[1, event.id], [2, null]])

  await reload()
  await editor.click([1, 1])
  expect([says(), editor.fieldValue('Text')]).toEqual(['Hello (col 0, row 1)', 'Hello'])
  await editor.click([2, 1])
  expect(says()).toBe('Nothing')
})

it('TESS-463: replacing, unlinking and erasing never delete a message', { timeout: 20_000 }, async () => {
  const { choose, editor, options, says, stored } = await setup([npc('a', 0, 1)], [message(1, 0, 'First'), message(2, 1, 'Second'), message(3, 2, 'Later', { activation: 'on_enter' })])
  await editor.click([0, 1])
  expect(await options()).toEqual(['Nothing', 'First (col 0, row 2)', 'Second (col 1, row 2)', 'New message'])
  await choose('Second (col 1, row 2)')
  expect((await stored()).links).toEqual([[0, 2]])
  await choose('Nothing')
  expect(says()).toBe('Nothing')
  expect((await stored()).links).toEqual([[0, null]])
  await choose('First (col 0, row 2)')
  await editor.selectTool('Eraser')
  await editor.click([0, 1])
  expect(await stored()).toEqual({ links: [], texts: ['First', 'Second', 'Later'] })
})

it.each([
  ['was deleted', 99, 'Missing message', 'The message was deleted'],
  ['runs in another way', 1, 'Later (col 0, row 2)', 'does not run with the action key'],
])('TESS-463: explains a message that %s', async (_name, messageId, label, problem) => {
  const { editor, hint, says } = await setup([npc('a', 0, messageId)], [message(1, 0, 'Later', { activation: 'on_enter' })])
  await editor.click([0, 1])
  expect([says(), hint()]).toEqual([label, expect.stringContaining(problem)])
})

it('TESS-463: tells which NPC says a message, and when several do', async () => {
  const { editor, hint, openTab } = await setup([npc('a', 0, 1), npc('b', 2, 1)], [message(1, 0, 'Hi'), message(2, 1, 'Sign')])
  await editor.click([0, 1])
  expect(hint()).toContain('2 NPCs say this message')
  await openTab('Events')
  await editor.click([0, 2])
  expect(editor.hasText('The NPC at col 0, row 1 says this message, so it cannot be read here.')).toBe(true)
  await editor.click([1, 2])
  expect(document.body.textContent).not.toContain('says this message')
})
