// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { selectActiveMapId, setActiveProjectId } from '../model/editorSlice'
import { renderEditor } from './harness/renderEditor'

const LIST = 'GET /api/projects/1/maps'
const EMPTY = 'Start with a map'
const FAILED = 'Could not load the maps'

describe('TESS-319: a project without maps', () => {
  it('offers to create one, which is open afterwards', async () => {
    const { api, editor, store } = await renderEditor({ data: (data) => { data.maps = []; data.mapGroups = [] } })
    expect([editor.hasText(EMPTY), editor.hasText('No maps yet')]).toEqual([true, true])
    await editor.clickButton('Create map')
    expect(editor.openDialogs()).toEqual(['Create map'])
    await editor.typeInto('Map name', 'Harbor')
    await editor.clickButton('Create')
    await editor.wait(1000)
    expect(selectActiveMapId(store.getState())).toBe(api.data.maps[0].id)
    expect([editor.hasText(EMPTY), editor.hasText('No maps yet')]).toEqual([false, false])
    expect(editor.tree()).toContain('Harbor')
  })
})

describe('TESS-319: a map list that is not known', () => {
  it('is loading at first', async () => {
    const { editor } = await renderEditor({ api: (api) => api.when(LIST, { delay: 3000 }) })
    expect(editor.count('Loading maps…')).toBe(2)
    expect([editor.hasText(EMPTY), editor.hasText('No maps yet')]).toEqual([false, false])
    await editor.wait(3000)
    expect(editor.count('Loading maps…')).toBe(0)
    expect(editor.tree()).toContain('Village')
  })

  it('is reported when it failed, and can be loaded again', async () => {
    const { api, editor, store } = await renderEditor({ api: (api) => api.when(LIST, { status: 500 }) })
    expect(editor.count(FAILED)).toBe(2)
    expect([editor.hasText(EMPTY), editor.hasText('No maps yet')]).toEqual([false, false])
    api.when(LIST, {})
    await editor.clickButton('Try again')
    await editor.wait(1000)
    expect(editor.count(FAILED)).toBe(0)
    expect(selectActiveMapId(store.getState())).toBe(api.data.maps[0].id)
  })

  it('does not show the maps of the previous project', async () => {
    const { api, editor, store } = await renderEditor({ data: (data) => { data.projects.push({ ...data.projects[0], id: 2, name: 'Other' }) } })
    api.when('GET /api/projects/2/maps', { status: 500 })
    await act(async () => { store.dispatch(setActiveProjectId(2)) })
    await editor.wait(1000)
    expect(editor.count(FAILED)).toBe(2)
    expect(editor.tree()).not.toContain('Village')
    expect(selectActiveMapId(store.getState())).toBeNull()
  })
})
