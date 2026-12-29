import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, onTestFinished, test, vi } from 'vitest'
import { emptyEquipment } from '../../model/equipment'
import { emptyStory } from '../../model/story'
import type { Project } from '../../model/types'
import { setActiveProjectId } from '../../model/editorSlice'
import { ProjectsStartPage } from '../../pages/ProjectsStartPage'
import { LoadProjectDialog } from '../dialogs/LoadProjectDialog'

const dispatch = vi.fn()
const close = vi.fn()
const query = {
  data: [] as Project[] | undefined,
  isFetching: false,
  isError: false,
  refetch: vi.fn(),
}

vi.mock('../../api/editorApi', () => ({
  useListProjectsQuery: () => query,
  useCreateProjectMutation: () => [vi.fn(), {}],
}))
vi.mock('../../../../app/hooks', () => ({ useAppDispatch: () => dispatch, useAppSelector: () => [] }))
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }))
vi.mock('../EditorTopBar', () => ({ EditorTopBar: () => null }))
vi.mock('../../../auth/hooks/useAuthErrorMessage', () => ({ useAuthErrorMessage: () => ({}) }))
vi.mock('../AppDialog', () => ({
  AppDialog: ({ open, title, children }: { open: boolean; title: string; children: ReactNode }) =>
    open ? <section role="dialog">{title}{children}</section> : null,
}))

// React batches updates, so observe when the page requests closure, before the next render.
vi.mock('react', async importOriginal => {
  const react = await importOriginal<typeof import('react')>()
  return { ...react, useState(initial: unknown) {
    const [value, set] = react.useState(initial)
    if (initial !== false) return [value, set]
    return [value, (next: unknown) => {
      if (value === true && next === false) close()
      set(next)
    }]
  } }
})

test.each(['editor', 'start'])('%s keeps project order, selection and close timing', wrapper => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.clearAllMocks()
  query.data = undefined
  query.isFetching = true
  query.isError = false
  const host = document.createElement('div')
  const root = createRoot(host)
  onTestFinished(() => {
    act(() => root.unmount())
    vi.unstubAllGlobals()
  })
  const load = vi.fn()
  const render = () => act(() => root.render(wrapper === 'start' ? <ProjectsStartPage /> :
    <LoadProjectDialog open projectQuery={query} activeProjectId={2} onLoad={load} onClose={close} />))
  render()
  if (wrapper === 'start') {
    const open = Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Open project')
    act(() => open!.click())
  }
  const dialog = host.querySelector('[role=dialog]')!
  expect(dialog.querySelector('[role=status]')?.textContent).toContain('Loading projects')
  expect(dialog.textContent).not.toContain('No projects available yet.')
  query.isFetching = false
  query.isError = true
  render()
  expect(dialog.querySelector('[role=alert]')?.textContent).toContain('Could not load projects')
  expect(dialog.textContent).not.toContain('No projects available yet.')
  const retry = dialog.querySelector('button')!
  expect(retry.textContent).toBe('Retry')
  act(() => retry.click())
  expect(query.refetch).toHaveBeenCalledOnce()
  query.isFetching = true
  query.isError = false
  render()
  expect(dialog.querySelector('[role=status]')?.textContent).toContain('Loading projects')
  query.isFetching = false
  query.data = []
  render()
  expect(dialog.textContent).toBe((wrapper === 'start' ? 'Open project' : 'Load project') + 'No projects available yet.')
  const defaults = { ownerId: 1, entryPoint: null, playerConfig: null, equipment: emptyEquipment, hudSettings: null, sounds: {}, story: emptyStory, overworldGroupId: null, createdAt: '', updatedAt: '' }
  query.data = [
    { ...defaults, id: 2, name: 'Zoo', description: null },
    { ...defaults, id: 1, name: 'Alps', description: 'Snow' },
  ]
  render()
  const rows = Array.from(dialog.querySelectorAll<HTMLElement>('[role=button]'))
  expect(rows.map(row => row.textContent)).toEqual(['ZooNo description', 'AlpsSnow'])
  expect(rows.map(row => row.classList.contains('Mui-selected'))).toEqual([wrapper === 'editor', false])
  act(() => rows[1].click())
  expect(close).toHaveBeenCalledOnce()
  if (wrapper === 'editor') {
    expect(load).toHaveBeenCalledWith(1, 'Alps')
    expect(load).toHaveBeenCalledBefore(close)
  } else {
    expect(dispatch).toHaveBeenNthCalledWith(1, setActiveProjectId(1))
    expect(close).toHaveBeenCalledBefore(dispatch)
    expect(host.querySelector('[role=dialog]')).toBeNull()
  }
})
