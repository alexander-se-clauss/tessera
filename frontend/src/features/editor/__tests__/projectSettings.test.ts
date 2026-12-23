// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import type { PlayerConfig, Project, ProjectRequest } from '../model/types'
import { FOREST_ID, HERO_ID, OVERWORLD_ID, VILLAGE_ID } from './harness/fixtures'
import { renderEditor } from './harness/renderEditor'

const SAVE = 'PUT /api/projects/1'
const ENTRY_POINT = { mapId: VILLAGE_ID, x: 1, y: 1 }
const PLAYER: PlayerConfig = { spriteId: HERO_ID, moveSpeed: 3, collisionBox: { offsetX: 2, offsetY: 6, width: 12, height: 10 } }
const NO_MIRRORING = { leftToRight: false, rightToLeft: false }

/** Opens the editor with a changed project. The default one has no description and no overworld group. */
async function openProject(changes: Partial<Project> = {}) {
  const app = await renderEditor({ data: (data) => { Object.assign(data.projects[0], changes) } })
  const { api, editor } = app
  return {
    ...app,
    bodies: () => api.requests<ProjectRequest>(SAVE),
    async saveEntryPoint(x: string, y: string, map?: string) {
      await editor.openMenu('Project', 'Project Properties…')
      if (map) await editor.chooseInDialog(map)
      await editor.typeInto('X', x)
      await editor.typeInto('Y', y)
      await editor.clickButton('Save')
      await editor.wait(500)
    },
    async savePlayer(width: string) {
      await editor.openMenu('Player', 'Configure player…')
      await editor.wait(500)
      await editor.typeInto('Width (px)', width)
      await editor.clickButton('Save Changes')
      await editor.wait(500)
    },
  }
}

describe('saving the entry point', () => {
  it('sends the whole project, without a missing description', async () => {
    const project = await openProject()
    await project.saveEntryPoint('3', '2', 'Forest')

    expect(project.bodies()).toEqual([
      { name: 'Adventure', entryPoint: { mapId: FOREST_ID, x: 3, y: 2 }, playerConfig: PLAYER, overworldGroupId: null },
    ])
    expect(project.bodies()[0]).not.toHaveProperty('description')
    expect(project.editor.openDialogs()).toEqual([])
  })

  it('keeps the description and the overworld group', async () => {
    const project = await openProject({ description: 'A journey', overworldGroupId: OVERWORLD_ID })
    await project.saveEntryPoint('3', '2')

    expect(project.bodies()).toEqual([{
      name: 'Adventure',
      description: 'A journey',
      entryPoint: { mapId: VILLAGE_ID, x: 3, y: 2 },
      playerConfig: PLAYER,
      overworldGroupId: OVERWORLD_ID,
    }])
  })

  it('sends null when it is cleared', async () => {
    const project = await openProject()
    await project.editor.openMenu('Project', 'Project Properties…')
    await project.editor.clickButton('Clear')
    await project.editor.wait(500)

    expect(project.bodies()).toEqual([{ name: 'Adventure', entryPoint: null, playerConfig: PLAYER, overworldGroupId: null }])
    expect(project.editor.openDialogs()).toEqual([])
  })

  it('sends null for a missing player configuration', async () => {
    const project = await openProject({ playerConfig: null })
    await project.saveEntryPoint('3', '2')
    expect(project.bodies()[0].playerConfig).toBeNull()
  })

  it('sends the player configuration that was just saved, before the project is loaded again', async () => {
    const project = await openProject()
    project.api.when('GET /api/projects', { delay: 5000 })
    await project.savePlayer('9')
    await project.saveEntryPoint('3', '2')

    expect(project.bodies()[1]).toEqual({
      name: 'Adventure',
      entryPoint: { mapId: VILLAGE_ID, x: 3, y: 2 },
      playerConfig: { ...PLAYER, collisionBox: { ...PLAYER.collisionBox, width: 9 }, mirrorMovements: NO_MIRRORING },
      overworldGroupId: null,
    })
  })
})

describe('saving the player configuration', () => {
  it.each([
    ['with', { description: 'A journey', overworldGroupId: OVERWORLD_ID, entryPoint: ENTRY_POINT }, { description: 'A journey' }],
    ['without', { description: null, overworldGroupId: null, entryPoint: null }, {}],
  ])('sends the whole project %s optional settings', async (_, settings, description) => {
    const project = await openProject(settings)
    await project.savePlayer('9')

    expect(project.bodies()).toEqual([{
      name: 'Adventure',
      ...description,
      entryPoint: settings.entryPoint,
      playerConfig: { ...PLAYER, collisionBox: { ...PLAYER.collisionBox, width: 9 }, mirrorMovements: NO_MIRRORING },
      overworldGroupId: settings.overworldGroupId,
    }])
    expect(project.editor.openDialogs()).toEqual([])
  })
})

describe('TESS-29: when saving fails', () => {
  it('shows it in the project properties, keeps the input and can try again', async () => {
    const project = await openProject()
    project.api.when(SAVE, { status: 500 })
    await project.saveEntryPoint('3', '2')
    expect(project.editor.openDialogs()).toEqual(['Project Properties'])
    expect(project.editor.hasText('Could not save the project properties. Check your connection and try again.')).toBe(true)
    expect(project.editor.fieldValue('X')).toBe('3')

    project.api.when(SAVE, {})
    await project.editor.clickButton('Save')
    await project.editor.wait(500)
    expect(project.editor.openDialogs()).toEqual([])
    expect(document.querySelector('[role="alert"]')).toBeNull()
    expect(project.api.data.projects[0].entryPoint).toEqual({ mapId: VILLAGE_ID, x: 3, y: 2 })
  })

  it('shows it in the player configuration, keeps the input and can try again', async () => {
    const project = await openProject()
    project.api.when(SAVE, { status: 500 })
    await project.savePlayer('9')
    expect(project.editor.openDialogs()).toEqual(['Configure Player'])
    expect(project.editor.hasText('Could not save the player configuration. Check your connection and try again.')).toBe(true)
    expect(project.editor.fieldValue('Width (px)')).toBe('9')

    project.api.when(SAVE, {})
    await project.editor.clickButton('Save Changes')
    await project.editor.wait(500)
    expect(project.editor.openDialogs()).toEqual([])
    expect(project.api.data.projects[0].playerConfig?.collisionBox.width).toBe(9)
  })
})
