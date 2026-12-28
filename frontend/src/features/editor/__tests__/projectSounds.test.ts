import { expect, it } from 'vitest'
import { renderEditor } from './harness/renderEditor'

const SAVE = 'PUT /api/projects/1/sounds'

it('TESS-480: saves the sounds and shows them when the dialog opens again', async () => {
  const { editor, api } = await renderEditor({ data: (data) => { data.projects[0].sounds = { areaMusic: 'off' } } })
  const value = () => document.querySelector('[role="dialog"] [role="combobox"]')?.textContent
  await editor.openMenu('Project', 'Configure Sounds…')
  await editor.wait(300)
  expect(value()).toBe('Off')

  api.when(SAVE, { status: 400, body: { message: 'A chosen sound does not belong to this project.' } })
  await editor.clickButton('Save Changes')
  await editor.wait(300)
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Could not save the sounds.')

  api.when(SAVE, {})
  await editor.clickButton('Save Changes')
  await editor.wait(500)
  expect(api.requests(SAVE)).toEqual([{ areaMusic: 'off' }, { areaMusic: 'off' }])
  expect(editor.openDialogs()).toEqual([])
  await editor.openMenu('Project', 'Configure Sounds…')
  await editor.wait(300)
  expect(value()).toBe('Off')
})
