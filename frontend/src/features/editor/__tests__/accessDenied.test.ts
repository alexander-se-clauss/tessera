// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { readStoredToken, writeStoredToken } from '../../auth/model/authStorage'
import { PROJECT_ID } from './harness/fixtures'
import { TEST_TOKEN, TEST_USER } from './harness/mockApi'
import { renderEditor } from './harness/renderEditor'

describe('access denied', () => {
  it('keeps the session and leads to the project list after a 403', async () => {
    const { api, store, editor } = await renderEditor()
    writeStoredToken(TEST_TOKEN)
    api.when('GET /api/maps/2', { status: 403 })
    await editor.clickText('Forest')
    await editor.wait(100)

    expect(store.getState().auth).toEqual({ token: TEST_TOKEN, user: TEST_USER, status: 'authenticated' })
    expect(readStoredToken()).toBe(TEST_TOKEN)
    expect(store.getState().editor.activeProjectId).toBeNull()
    expect(editor.hasText('Welcome back, tester')).toBe(true)

    await editor.clickButton('Open project')
    await editor.clickText('Adventure')
    await editor.wait(100)
    expect(store.getState().editor.activeProjectId).toBe(PROJECT_ID)
  })

  it('shows a message when a request on the project list is denied', async () => {
    const { api, editor } = await renderEditor()
    await editor.openMenu('Project', 'Close Project')
    api.when('POST /api/projects', { status: 403 })
    await editor.clickButton('New project')
    await editor.typeInto('Project name', 'Dungeon')
    await editor.clickButton('Create')
    await editor.wait(100)

    expect(editor.hasText('Request failed.')).toBe(true)
  })

  it('ends the session after a 401', async () => {
    const { api, store, editor } = await renderEditor()
    writeStoredToken(TEST_TOKEN)
    api.when('GET /api/maps/2', { status: 401 })
    await editor.clickText('Forest')
    await editor.wait(100)

    expect(store.getState().auth).toEqual({ token: null, user: null, status: 'anonymous' })
    expect(readStoredToken()).toBeNull()
    expect(store.getState().editor.activeProjectId).toBeNull()
    expect(editor.hasText('Sign in')).toBe(true)
  })
})
