// @vitest-environment happy-dom
import { act } from 'react'
import { expect, it } from 'vitest'
import { editorApi } from '../api/editorApi'
import type { Dialog } from '../model/dialog'
import { emptyEquipment } from '../model/equipment'
import type { StoryPhase } from '../model/story'
import { LABELS, required } from './harness/elements'
import { FOREST_ID, makeEvent } from './harness/fixtures'
import { renderEditor } from './harness/renderEditor'

const SHOP: Dialog = {
  entryId: 'a',
  nodes: [
    { id: 'a', text: 'Hello', choices: [{ id: 'x', label: 'Buy', nextId: 'b', checkpointId: 999, requests: [{ itemType: 'equipment', itemId: 'gone', amount: 1, action: 'check' }, { itemType: 'rupee', amount: 5, action: 'handover' }] }, { id: 'y', label: 'Leave' }] },
    { id: 'b', text: 'Thanks' },
  ],
}

/** Opens the message at 2,2. */
async function setup(properties: Record<string, unknown>, phases: StoryPhase[] = []) {
  const app = await renderEditor({ data: (data) => {
    data.projects[0].story = { revision: 1, phases }
    data.events = [
      makeEvent(500, 2, 2, { type: 'message', name: 'Seller', properties }),
      makeEvent(501, 1, 1, { type: 'checkpoint', name: 'Well', mapId: FOREST_ID }),
    ]
    data.projects[0].equipment = { ...emptyEquipment, items: [{ id: 'bottle', name: 'Bottle', icon: null, actionSetId: null }] }
  } })
  const { api, editor, store } = app
  await editor.selectTab('Events')
  await editor.selectTool('Select')
  await editor.click([2, 2])

  const dialogs = () => [...document.querySelectorAll<HTMLElement>('[role="dialog"]')]
  const dialog = () => required(dialogs()[0], 'dialog editor')
  const rows = (group: string) => [...dialog().querySelectorAll<HTMLButtonElement>(`[role="group"][aria-label="${group}"] button[aria-pressed]`)]
  const field = (label: string) => required(
    dialog().querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)
      ?? [...dialog().querySelectorAll(LABELS)].find(({ textContent }) => textContent === label)?.parentElement?.querySelector<HTMLInputElement | HTMLTextAreaElement>('textarea, input'), label,
  )
  const select = (label: string) => required(dialog().querySelector<HTMLElement>(`[role="combobox"][aria-label="${label}"]`), label)
  const click = async (element: HTMLElement) => { await act(async () => { element.click() }); await editor.wait(300) }
  const button = (name: string, root: ParentNode = document) => required(
    [...root.querySelectorAll<HTMLButtonElement>('button')].findLast((item) => (item.getAttribute('aria-label') ?? item.textContent) === name), `button "${name}"`,
  )
  /** The project item of the only row that has one. */
  const item = () => required([...dialog().querySelectorAll<HTMLElement>('.MuiTextField-root')].find((candidate) => candidate.querySelector(LABELS)?.textContent === 'Item')?.querySelector<HTMLElement>('[role="combobox"]'), 'project item')
  const openSelect = (element: HTMLElement) => act(async () => { element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })) })
  const open = (label: string) => openSelect(select(label))
  const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')]
  return {
    ...app,
    click: (name: string) => click(button(name)),
    isDisabled: (name: string) => button(name).disabled,
    has: (name: string) => dialog().querySelector(`button[aria-label="${name}"]`) !== null,
    isOpen: () => dialogs().length > 0,
    text: () => dialog().textContent,
    steps: () => rows('Steps').map(({ textContent }) => textContent),
    answers: () => rows('Answers').map(({ textContent }) => textContent),
    selectStep: (index: number) => click(rows('Steps')[index]),
    selectAnswer: (index: number) => click(rows('Answers')[index]),
    type: async (label: string, value: string) => {
      const input = field(label)
      await act(async () => {
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!.call(input, value)
        input.dispatchEvent(new Event('input', { bubbles: true }))
      })
    },
    value: (label: string) => field(label).value,
    chosen: (label: string) => select(label).textContent,
    choose: async (label: string, option: string) => {
      await open(label)
      await click(required(options().find(({ textContent }) => textContent === option), option))
      await editor.wait(500)
    },
    chosenItem: () => item().textContent,
    chooseItem: async (option: string) => {
      await openSelect(item())
      await click(required(options().find(({ textContent }) => textContent === option), option))
      await editor.wait(500)
    },
    options: async (label: string) => {
      await open(label)
      const texts = options().map(({ textContent }) => textContent)
      await click(required(options().find((item) => item.getAttribute('aria-selected') === 'true'), 'selected option'))
      await editor.wait(500)
      return texts
    },
    chooseMenu: async (menu: string, label: string, confirmation: string) => {
      await click(button(menu))
      const item = () => required([...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(({ textContent }) => textContent?.startsWith(label) || textContent?.startsWith(confirmation)), label)
      await click(item())
      await click(item())
      await editor.wait(500)
    },
    stored: async () => {
      await editor.wait(1000)
      return api.data.events.find(({ id }) => id === 500)!.properties
    },
    reload: async () => {
      await editor.click([0, 0])
      await act(async () => { store.dispatch(editorApi.util.resetApiState()) })
      await editor.wait(1000)
      await editor.click([2, 2])
    },
  }
}

// The whole workflow in one go. CI needs about ten times as long for it as a local run, which is over the default limit.
it('TESS-462: a sign becomes a shop with two outcomes, and is the same after a reload', async () => {
  const game = await setup({ text: 'A potion?', activation: 'on_interact' })
  expect(document.body.textContent).not.toContain('goes on with K')
  await game.click('Add answers or gifts…')
  expect(game.text()).not.toMatch(/goes on with K|Add an answer to let/)
  expect([game.steps(), game.value('Text')]).toEqual([['1. A potion?Start'], 'A potion?'])

  await game.click('New answer')
  expect(game.isDisabled('Save dialog')).toBe(true)
  await game.type('Answer text', 'Buy')
  await game.click('Player gives: add item')
  await game.type('Player gives, item 1, amount', '10')
  await game.click('Player must have: add item')
  await game.choose('Player must have, item 1', 'Item')
  expect([game.text().includes('Choose an item.'), game.isDisabled('Save dialog')]).toEqual([true, true])
  await game.chooseItem('Bottle')
  expect(game.text()).not.toContain('Only the price')
  expect(await game.options('Required checkpoint')).toEqual(['None', 'Forest: Well, col 1, row 1'])
  await game.choose('Required checkpoint', 'Forest: Well, col 1, row 1')
  await game.choose('Answer leads to', 'New step')
  await game.choose('Failed answer leads to', 'New step')
  await game.click('New answer')
  await game.type('Answer text', 'Leave')
  await game.selectStep(1)
  await game.type('Text', 'Thank you!')
  await game.selectStep(2)
  await game.type('Text', 'Come back later.')
  await game.choose('Step leads to', '1. A potion?')
  await game.click('Save dialog')
  expect(game.isOpen()).toBe(false)

  const { dialog, ...others } = await game.stored() as { dialog: Dialog }
  expect(others).toEqual({ text: 'A potion?', activation: 'on_interact' })
  const [start, success, failure] = dialog.nodes
  expect(dialog).toEqual({
    entryId: start.id,
    nodes: [
      {
        id: start.id, text: 'A potion?', choices: [
          { id: expect.any(String), label: 'Buy', checkpointId: 501, requests: [{ itemType: 'equipment', itemId: 'bottle', amount: 1, action: 'check' }, { itemType: 'rupee', amount: 10, action: 'handover' }], nextId: success.id, failureId: failure.id },
          { id: expect.any(String), label: 'Leave' },
        ],
      },
      { id: success.id, text: 'Thank you!' },
      { id: failure.id, text: 'Come back later.', nextId: start.id },
    ],
  })

  await game.reload()
  await game.click('Edit dialog…')
  expect([game.steps(), game.answers()]).toEqual([['1. A potion?Start', '2. Thank you!', '3. Come back later.'], ['Buy10 rupees', 'Leave']])
  expect([game.chosen('Answer leads to'), game.chosen('Failed answer leads to'), game.chosenItem()]).toEqual(['2. Thank you!', '3. Come back later.', 'Bottle'])
  await game.click('Cancel')
  expect(game.isOpen()).toBe(false)
}, 20_000)

it('TESS-462: answers are reordered, renamed and deleted, and an answer without a price is free', async () => {
  const game = await setup({ text: '', dialog: SHOP })
  await game.click('Edit dialog…')
  await game.click('Player gives, item 1: remove')
  await game.type('Answer text', 'Take')
  await game.click('Move answer down')
  expect(game.answers()).toEqual(['Leave', 'Take'])
  await game.selectAnswer(0)
  await game.click('Delete answer')
  await game.click('Save dialog')
  const { dialog } = await game.stored() as { dialog: Dialog }
  expect(dialog.nodes[0].choices).toEqual([{ id: 'x', label: 'Take', nextId: 'b', checkpointId: 999, requests: [{ itemType: 'equipment', itemId: 'gone', amount: 1, action: 'check' }] }])
})

it('TESS-462: a deleted step has to be replaced where answers led to it', async () => {
  const game = await setup({ text: '', dialog: SHOP })
  await game.click('Edit dialog…')
  await game.selectStep(1)
  await game.chooseMenu('Step options', 'Delete step', 'Click again')
  expect([game.steps().length, game.chosen('Answer leads to'), game.isDisabled('Save dialog')]).toEqual([1, 'Missing step', true])
  expect(game.text()).toContain('This step was deleted. Choose another one.')
  await game.choose('Answer leads to', 'End of the dialog')
  expect(game.isDisabled('Save dialog')).toBe(false)
})

it('TESS-462: explains items and checkpoints that were deleted, but still saves', async () => {
  const game = await setup({ text: '', dialog: SHOP })
  await game.click('Edit dialog…')
  expect([game.chosenItem(), game.chosen('Required checkpoint')]).toEqual(['Missing: gone', 'Missing checkpoint'])
  expect(game.isDisabled('Save dialog')).toBe(false)
})

it('TESS-462: asks before changes are lost, and keeps the draft', async () => {
  const game = await setup({ text: 'Hello' })
  await game.click('Add answers or gifts…')
  await game.click('New answer')
  await game.type('Answer text', 'Yes')
  await game.click('Cancel')
  await game.click('Keep editing')
  await game.editor.wait(500)
  expect(game.answers()).toEqual(['Yes'])
  await game.click('Cancel')
  await game.click('Discard')
  await game.editor.wait(500)
  expect([game.isOpen(), await game.stored()]).toEqual([false, { text: 'Hello' }])
})

it('TESS-462: goes back to the old text only after a confirmation', async () => {
  const game = await setup({ text: 'Closed today', dialog: SHOP })
  await game.chooseMenu('Dialog options', 'Use only a text', 'Click again')
  expect(await game.stored()).toEqual({ text: 'Closed today' })
  expect(game.editor.fieldValue('Text')).toBe('Closed today')
})

it.each([['broken links', { ...SHOP, entryId: 'gone' }, true], ['an unknown form', 'old', false]])('TESS-462: tells about a saved dialog with %s', async (_name, dialog, canEdit) => {
  const game = await setup({ text: 'Hi', dialog })
  expect(document.querySelector('[role="group"][aria-label="Dialog"] [role="alert"]')?.textContent).toContain('the game shows only the text')
  expect([...document.querySelectorAll('button')].some(({ textContent }) => textContent === 'Edit dialog…')).toBe(canEdit)
  expect((await game.stored()).dialog).toEqual(dialog)
})

it('TESS-469: a gift step is built without answers, and says that it repeats', async () => {
  const game = await setup({ text: 'Take this' })
  await game.click('Add answers or gifts…')
  await game.click('Player receives: add item')
  await game.choose('Player receives, item 1', 'Quest item (counted)')
  await game.type('Item ID', 'herb')
  await game.type('Player receives, item 1, amount', '3')
  expect(game.text()).toContain('Given each time the message runs.')
  await game.click('Save dialog')
  const { dialog } = await game.stored() as { dialog: Dialog }
  expect(dialog.nodes).toEqual([{ id: expect.any(String), text: 'Take this', rewards: [{ itemType: 'custom', itemId: 'herb', amount: 3 }] }])
})

it('TESS-469: a shop keeps its conditions when only a text changes', async () => {
  const game = await setup({ text: '', dialog: SHOP, oneTime: true })
  await game.click('Edit dialog…')
  expect([game.value('Player gives, item 1, amount'), game.text().includes('also uses up the message')]).toEqual(['5', true])
  await game.type('Answer text', 'Purchase')
  await game.click('Save dialog')
  const [{ choices }] = (await game.stored() as { dialog: Dialog }).dialog.nodes
  expect(choices![0]).toEqual({ ...SHOP.nodes[0].choices![0], label: 'Purchase' })
})

it('TESS-474: a check leads to a last step with the reward, and both are the same after a reload', async () => {
  const game = await setup({ text: 'Show me the key.' })
  await game.click('Add answers or gifts…')
  expect(game.text()).not.toContain('If the step fails')
  await game.click('Player must have: add item')
  await game.choose('Player must have, item 1', 'Small key')
  expect(game.has('Player receives: add item')).toBe(false)
  await game.choose('Step leads to', 'New step')
  await game.choose('Failed step leads to', 'New step')
  await game.selectStep(1)
  await game.type('Text', 'Here is your reward.')
  await game.click('Player receives: add item')
  await game.type('Player receives, item 1, amount', '5')
  expect(game.has('Player must have: add item')).toBe(false)
  await game.selectStep(2)
  await game.type('Text', 'Come back.')
  expect(game.text()).toMatch(/Show me the key\.StartMust have Small key.*Continue · Success.*Here is your reward\.Receives 5 × Rupee.*Continue · Failure.*Come back\./)
  await game.click('Save dialog')

  const { dialog } = await game.stored() as { dialog: Dialog }
  const [check, success, failure] = dialog.nodes
  expect(dialog.nodes).toEqual([
    { id: check.id, text: 'Show me the key.', nextId: success.id, failureId: failure.id, requests: [{ itemType: 'small_key', amount: 1, action: 'check' }] },
    { id: success.id, text: 'Here is your reward.', rewards: [{ itemType: 'rupee', amount: 5 }] }, { id: failure.id, text: 'Come back.' },
  ])
  await game.reload()
  await game.click('Edit dialog…')
  expect([game.chosen('Player must have, item 1'), game.chosen('Failed step leads to')]).toEqual(['Small key', '3. Come back.'])
}, 20_000)

it('TESS-474: explains why an ending with a reward cannot go on, and keeps the reward', async () => {
  const game = await setup({ text: '', dialog: { entryId: 'a', nodes: [{ id: 'a', text: 'Hello', choices: [{ id: 'x', label: 'Take', rewards: [{ itemType: 'rupee', amount: 5 }] }, { id: 'y', label: 'Leave' }] }, { id: 'b', text: 'Bye' }] } })
  await game.click('Edit dialog…')
  await game.choose('Answer leads to', '2. Bye')
  expect([game.text().includes('An answer that gives a reward has to end the dialog.'), game.isDisabled('Save dialog'), game.value('Player receives, item 1, amount')]).toEqual([true, true, '5'])
  await game.choose('Answer leads to', 'End of the dialog')
  expect([game.text().includes('has to end the dialog'), game.isDisabled('Save dialog')]).toEqual([false, false])
  // The other answer goes on, so it is not offered a reward.
  await game.selectAnswer(1)
  expect(game.has('Player receives: add item')).toBe(true)
  await game.choose('Answer leads to', '2. Bye')
  expect([game.has('Player receives: add item'), game.isDisabled('Save dialog')]).toEqual([false, false])
}, 20_000)

it('TESS-545: a stored step that checks and gives is not played, stays complete and is saved only after a correction', async () => {
  const invalid: Dialog = { entryId: 'a', nodes: [
    { id: 'a', text: 'Key?', requests: [{ itemType: 'small_key', amount: 1, action: 'check' }], rewards: [{ itemType: 'rupee', amount: 5 }], nextId: 'b' }, { id: 'b', text: 'Welcome' },
  ] }
  const game = await setup({ text: 'Hi', dialog: invalid })
  expect(document.querySelector('[role="group"][aria-label="Dialog"] [role="alert"]')?.textContent).toContain('the game shows only the text')
  await game.click('Edit dialog…')
  expect([game.chosen('Player must have, item 1'), game.value('Player receives, item 1, amount')]).toEqual(['Small key', '5'])
  expect([game.text().includes('but not both'), game.isDisabled('Save dialog')]).toEqual([true, true])
  await game.click('Player receives, item 1: remove')
  await game.selectStep(1)
  await game.click('Player receives: add item')
  await game.click('Save dialog')
  expect((await game.stored()).dialog).toEqual({ entryId: 'a', nodes: [
    { id: 'a', text: 'Key?', requests: invalid.nodes[0].requests, nextId: 'b' }, { id: 'b', text: 'Welcome', rewards: [{ itemType: 'rupee', amount: 1 }] },
  ] })
}, 20_000)

it('TESS-474: warns about a price before a reward that may not fit', async () => {
  const game = await setup({ text: '', dialog: { entryId: 'a', nodes: [{ id: 'a', text: 'A sword?', requests: [{ itemType: 'rupee', amount: 5, action: 'handover' }], nextId: 'b' }, { id: 'b', text: 'Here', rewards: [{ itemType: 'rupee', amount: 1 }] }] } })
  await game.click('Edit dialog…')
  expect([game.text().includes('The player pays here even if'), game.isDisabled('Save dialog')]).toEqual([true, false])
  await game.choose('Step leads to', 'End of the dialog')
  expect(game.text()).not.toContain('The player pays here even if')
})

it('TESS-496: an answer advances the story, and is the same after a reload', async () => {
  const LABEL = 'Advance the story from phase'
  const properties = { dialog: { entryId: 'a', nodes: [{ id: 'a', text: 'Help?', choices: [{ id: 'x', label: 'Yes' }, { id: 'y', label: 'No' }] }] } }
  const app = await setup(properties, [{ id: 'search', name: 'Search' }, { id: 'homecoming', name: 'Homecoming' }])
  await app.click('Edit dialog…')
  expect(await app.options(LABEL)).toEqual(['Does not advance', 'Standard', 'Search'])
  await app.choose(LABEL, 'Standard')
  expect(app.text()).toContain('Goes on to “Search” when the dialog ends.')
  await app.click('Save dialog')
  expect((await app.stored()).dialog).toEqual({ entryId: 'a', nodes: [{ id: 'a', text: 'Help?', choices: [{ id: 'x', label: 'Yes', fromPhase: 'standard' }, { id: 'y', label: 'No' }] }] })

  await app.reload()
  await app.click('Edit dialog…')
  expect(app.chosen(LABEL)).toBe('Standard')
  await app.selectAnswer(1)
  expect(app.chosen(LABEL)).toBe('Does not advance')
  await app.selectAnswer(0)
  await app.choose(LABEL, 'Does not advance')
  await app.click('Save dialog')
  expect(await app.stored()).toEqual(properties)
}, 30_000)

it('TESS-496: marks a source that has lost its next phase, but can save the dialog', async () => {
  const choices = [{ id: 'x', label: 'Yes', fromPhase: 'search' }, { id: 'y', label: 'No' }]
  const app = await setup({ dialog: { entryId: 'a', nodes: [{ id: 'a', text: 'Help?', choices }] } }, [{ id: 'search', name: 'Search' }])
  await app.click('Edit dialog…')
  expect(app.text()).toContain('No phase follows the chosen one.')
  expect(app.isDisabled('Save dialog')).toBe(false)
})

it('TESS-496: shows no story settings without named phases', async () => {
  const plain = await setup({ dialog: { entryId: 'a', nodes: [{ id: 'a', text: 'Help?', choices: [{ id: 'y', label: 'No' }] }] } })
  await plain.click('Edit dialog…')
  expect(document.querySelector('[aria-label="Advance the story from phase"]')).toBeNull()
})
