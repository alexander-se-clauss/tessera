// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { editorApi } from '../api/editorApi'
import type { Dialog } from '../model/dialog'
import { npcMessage } from '../model/npcs'
import { NO_EDITS, type PhaseEdits, resolveMap } from '../model/phases'
import type { MapEvent, PlacedNpc } from '../model/types'
import { stubCanvas } from './harness/canvasStub'
import { LABELS, required } from './harness/elements'
import { type EditorData, HERO_ID, makeEvent, VILLAGE_ID } from './harness/fixtures'
import { AUTOSAVE_DELAY, renderEditor } from './harness/renderEditor'

const npc = (id: string, x: number, messageId: number | null = null): PlacedNpc => ({ id, spriteId: HERO_ID, x, y: 1, facing: 'down', messageId })
const message = (id: number, x: number, text: string, properties = {}) => makeEvent(id, x, 2, { type: 'message', properties: { text, ...properties } })

async function setup(npcs: PlacedNpc[], events: MapEvent[] = [], change?: (data: EditorData) => void) {
  const app = await renderEditor({ data: (data) => {
    data.maps.find(({ id }) => id === VILLAGE_ID)!.npcs = npcs
    data.events = events
    change?.(data)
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
  const { api, editor, reload, says, stored } = await setup([npc('a', 0), npc('b', 2)])
  await editor.click([0, 1])
  expect(says()).toBe('Nothing')
  expect(document.body.textContent).not.toContain('talks with K')
  await editor.clickButton('New message')
  expect(document.querySelector('[aria-label="Conversation"]')?.textContent).not.toContain('New message')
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

describe('TESS-498: conversations through the story', () => {
  const PHASES = [{ id: 'search', name: 'Search' }, { id: 'homecoming', name: 'Homecoming' }]
  const ELDER = npc('elder', 0, 1)
  const HELLO = message(1, 0, 'Hello')

  async function story(npcs: PlacedNpc[], events: MapEvent[], phases: PhaseEdits[] = []) {
    const app = await setup(npcs, events, (data) => {
      data.projects[0].story = { revision: 1, phases: PHASES }
      data.maps.find(({ id }) => id === VILLAGE_ID)!.phases = phases
    })
    const { api, editor } = app
    return {
      ...app,
      selectPhase: async (name: string) => {
        const picker = required(document.querySelector('[aria-label="Story phase"]'), 'phase picker')
        await act(async () => { picker.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })) })
        await act(async () => { required([...document.querySelectorAll<HTMLElement>('[role="option"]')].find(({ textContent }) => textContent === name), name).click() })
      },
      /** What each NPC says in the phases after all saves. */
      lines: async () => {
        await editor.wait(AUTOSAVE_DELAY + 1000)
        const map = api.storedMap(VILLAGE_ID)
        return [null, 'search', 'homecoming'].map((id) => resolveMap(map, PHASES, id).npcs.map((placed) => npcMessage(placed, api.data.events)?.properties.text ?? null))
      },
    }
  }
  const searchLink = (messageId: number | null): PhaseEdits => ({ phaseId: 'search', objects: NO_EDITS, enemies: NO_EDITS, npcs: { ...NO_EDITS, changed: [{ id: 'elder', fields: { messageId } }] } })

  it('copies a shared message before an edit, and later phases inherit the copy, also after a reload', { timeout: 20_000 }, async () => {
    const { api, editor, says, selectPhase, lines, reload } = await story([ELDER, npc('other', 2, 1)], [HELLO])
    await selectPhase('Search')
    await editor.click([0, 1])
    expect(says()).toBe('As in Standard')
    expect(document.querySelector('[aria-label="Shared message"]')?.textContent).toContain('Hello')
    await editor.clickButton('Edit in Search')
    await editor.wait(500)
    await editor.typeInto('Text', 'Find her')
    expect(await lines()).toEqual([['Hello', 'Hello'], ['Find her', 'Hello'], ['Find her', 'Hello']])
    expect(api.data.events.map(({ properties }) => properties.onlySpoken)).toEqual(expect.arrayContaining([true, undefined]))

    await reload()
    await selectPhase('Homecoming')
    await editor.click([0, 1])
    expect(says()).toBe('As in Search')
    await editor.clickButton('Edit in Homecoming')
    await editor.wait(500)
    await editor.typeInto('Text', 'Welcome')
    expect(await lines()).toEqual([['Hello', 'Hello'], ['Find her', 'Hello'], ['Welcome', 'Hello']])
  })

  it('goes back to the phase before', { timeout: 20_000 }, async () => {
    const { choose, editor, says, selectPhase, lines, api } = await story([ELDER], [HELLO, message(2, 1, 'Find her'), message(3, 2, 'Welcome')], [
      searchLink(2), { ...searchLink(3), phaseId: 'homecoming' },
    ])
    await selectPhase('Homecoming')
    await editor.click([0, 1])
    await choose('As in Search')
    expect(says()).toBe('As in Search')
    expect(await lines()).toEqual([['Hello'], ['Find her'], ['Find her']])
    expect(api.data.events).toHaveLength(3)
  })

  it('silences an NPC from a phase on', async () => {
    const { choose, editor, says, selectPhase, lines } = await story([ELDER], [HELLO])
    await selectPhase('Search')
    await editor.click([0, 1])
    await choose('Nothing')
    expect(says()).toBe('Nothing')
    expect(await lines()).toEqual([['Hello'], [null], [null]])
  })

  it('copies answers with their requirements and effects', async () => {
    const dialog: Dialog = { entryId: 'a', nodes: [{ id: 'a', text: 'Help?', choices: [{ id: 'yes', label: 'Yes', requests: [{ itemType: 'rupee', amount: 5, action: 'handover' }], fromPhase: 'search' }, { id: 'no', label: 'No' }] }] }
    const { api, editor, selectPhase } = await story([ELDER], [message(1, 0, 'Old', { dialog, oneTime: true })])
    await selectPhase('Search')
    await editor.click([0, 1])
    await editor.clickButton('Edit in Search')
    await editor.wait(1000)
    expect(api.data.events.map(({ properties }) => [properties.dialog, properties.oneTime])).toEqual([[dialog, true], [dialog, true]])
  })

  it('edits a message directly if only this NPC has it from this phase on', async () => {
    const { api, editor, selectPhase } = await story([ELDER], [HELLO, message(2, 1, 'Find her')], [searchLink(2)])
    await selectPhase('Search')
    await editor.click([0, 1])
    expect(editor.hasButton('Edit in Search')).toBe(false)
    await editor.typeInto('Text', 'Find him')
    await editor.wait(1000)
    expect(api.data.events.map(({ properties }) => properties.text).sort()).toEqual(['Find him', 'Hello'])
  })

  it('tells about a message of another phase, and about one that nobody says any more', async () => {
    const { editor, openTab } = await story([npc('elder', 0)], [message(2, 1, 'Find her'), message(3, 2, 'Lost', { onlySpoken: true })], [searchLink(2)])
    await openTab('Events')
    await editor.click([1, 2])
    expect(editor.hasText('An NPC says this message in another phase, so it cannot be read here.')).toBe(true)
    await editor.click([2, 2])
    expect(editor.hasText('This message was written for an NPC. No NPC says it now, so the game does not show it.')).toBe(true)
  })

  it('opens a broken link of a later phase in this phase', async () => {
    const { editor, hint, openTab } = await story([ELDER], [HELLO], [searchLink(99)])
    await openTab('Events')
    await editor.wait(500)
    const problem = required([...document.querySelectorAll<HTMLElement>('button')].find(({ textContent }) => textContent?.includes('From Search on: Its message was deleted')), 'problem')
    await act(async () => { problem.click() })
    expect(document.querySelector('[aria-label="Story phase"]')?.textContent).toBe('Search')
    expect(hint()).toContain('The message was deleted')
  })
})
