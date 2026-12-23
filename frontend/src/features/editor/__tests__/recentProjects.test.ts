// @vitest-environment happy-dom
import { act } from 'react'
import { expect, it } from 'vitest'
import { recordRecentProject } from '../model/recentProjectsSlice'
import { renderEditor } from './harness/renderEditor'

it('names each removal action and removes only its recent entry', async () => {
  const { api, store, editor } = await renderEditor({
    data(data) {
      data.projects.push({ ...data.projects[0], id: 2, name: 'Sequel' })
    },
  })
  act(() => {
    for (const { id, name } of api.data.projects) store.dispatch(recordRecentProject({ id, name }))
  })
  await editor.openMenu('Project', 'Close Project')
  await editor.wait(500)
  expect(editor.hasButton('Remove Adventure from recent projects')).toBe(true)
  expect(editor.hasButton('Remove Sequel from recent projects')).toBe(true)
  await editor.clickButton('Remove Adventure from recent projects')
  expect(editor.hasButton('Remove Adventure from recent projects')).toBe(false)
  expect(editor.hasButton('Remove Sequel from recent projects')).toBe(true)
  expect(store.getState().recentProjects.map(entry => entry.id)).toEqual([2])
  expect(api.data.projects).toHaveLength(2)
})
