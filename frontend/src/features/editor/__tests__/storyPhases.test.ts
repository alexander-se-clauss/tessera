import { expect, it } from 'vitest'
import type { StoryPhase } from '../model/story'
import { renderEditor } from './harness/renderEditor'

const SAVE = 'PUT /api/projects/1/story'
const SEARCH = { id: '00000000-0000-4000-8000-000000000001', name: 'Search' }
const HOMECOMING = { id: '00000000-0000-4000-8000-000000000002', name: 'Homecoming' }

async function openStory(phases: StoryPhase[] = []) {
  const app = await renderEditor({ data: (data) => { data.projects[0].story = { revision: 4, phases } } })
  const open = async () => {
    await app.editor.openMenu('Project', 'Story…')
    await app.editor.wait(300)
  }
  await open()
  return {
    ...app,
    open,
    save: async () => {
      await app.editor.clickButton('Save Changes')
      await app.editor.wait(500)
    },
    /** Names with their predecessor. */
    rows: () => [...document.querySelectorAll('[aria-label="Story phases"] li')].map((row) => [
      row.querySelector('input')?.value ?? row.querySelectorAll('p')[1].textContent, [...row.querySelectorAll('p')].at(-1)?.textContent,
    ]),
  }
}

it('TESS-493: starts with Standard and adds phases after it', async () => {
  const { api, editor, open, rows, save } = await openStory()
  expect(rows()).toEqual([['Standard', 'Built in. Every game starts here.']])
  await editor.clickButton('Add phase')
  await editor.typeInto('Name of phase 2', ' Search ')
  await editor.clickButton('Add phase')
  await editor.typeInto('Name of phase 3', 'Homecoming')
  await save()

  const id = expect.stringMatching(/^[0-9a-f-]{36}$/)
  expect(api.requests(SAVE)).toEqual([{ revision: 4, phases: [{ id, name: 'Search' }, { id, name: 'Homecoming' }] }])
  expect(editor.openDialogs()).toEqual([])
  await open()
  expect(rows()).toEqual([['Standard', 'Built in. Every game starts here.'], ['Search', 'After Standard'], ['Homecoming', 'After Search']])
})

it('TESS-493: keeps the ID of a renamed phase', async () => {
  const { api, editor, save } = await openStory([SEARCH, HOMECOMING])
  await editor.typeInto('Name of phase 2', 'Quest')
  await save()
  expect(api.requests(SAVE)).toEqual([{ revision: 4, phases: [{ ...SEARCH, name: 'Quest' }, HOMECOMING] }])
})

it('TESS-493: does not save reserved, missing or repeated names', async () => {
  const { editor } = await openStory([SEARCH, HOMECOMING])
  for (const name of ['standard', ' ', 'SEARCH']) {
    await editor.typeInto('Name of phase 3', name)
    expect(editor.isButtonDisabled('Save Changes'), name).toBe(true)
  }
})

it('TESS-493: says why a used phase cannot be deleted and keeps the changes', async () => {
  const { api, editor, rows, save } = await openStory([SEARCH, HOMECOMING])
  api.when(SAVE, { status: 409, body: { message: 'The phase "Search" is still used: Map Village. Change these places first.' } })
  await editor.clickButton('Delete phase Search')
  expect(rows().slice(1)).toEqual([['Homecoming', 'After Standard']])
  await save()
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain('is still used: Map Village.')

  await editor.clickButton('Cancel')
  await editor.wait(300)
  expect(editor.openDialogs()).toContain('Discard changes?')
})
