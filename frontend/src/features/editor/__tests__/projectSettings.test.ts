// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import type { PlayerConfig, Project } from '../model/types'
import { FOREST_ID, HERO_ID, VILLAGE_ID } from './harness/fixtures'
import { renderEditor } from './harness/renderEditor'

const SAVE_PLAYER = 'PUT /api/projects/1/player-config'
const PLAYER: PlayerConfig = { spriteId: HERO_ID, moveSpeed: 3, pushDuration: 0.15, collisionBox: { offsetX: 2, offsetY: 6, width: 12, height: 10 } }

const widerPlayer = (width: number): PlayerConfig => ({
  ...PLAYER, invincibleDuration: 0.8, collisionBox: { ...PLAYER.collisionBox, width },
})

/** Opens the editor with a changed project. The default one has no description and no overworld group. */
async function openProject(changes: Partial<Project> = {}) {
  const app = await renderEditor({ data: (data) => { Object.assign(data.projects[0], changes) } })
  const { api, editor } = app
  return {
    ...app,
    changes: () => api.calls.filter((call) => call.method !== 'GET'),
    async clearEntryPoint() {
      await editor.selectTab('Events')
      await editor.clickButton('Game Start')
      await editor.clickButton('Remove Game Start')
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

describe('saving the player configuration', () => {
  it('sends only the player configuration', async () => {
    const project = await openProject()
    await project.savePlayer('9')

    expect(project.changes()).toEqual([{ method: 'PUT', path: '/api/projects/1/player-config', body: widerPlayer(9) }])
    expect(project.editor.openDialogs()).toEqual([])
  })
})

// The editor loads the project once. Another tab can change it after that.
describe('TESS-102: when another tab changed the project', () => {
  const settings = { description: 'A journey' }

  it.each([
    ['a new entry point', { mapId: FOREST_ID, x: 4, y: 3 }],
    ['a cleared entry point', null],
  ])('saving the player configuration keeps %s', async (_, entryPoint) => {
    const project = await openProject(settings)
    project.api.data.projects = [{ ...project.api.data.projects[0], entryPoint }]
    await project.savePlayer('9')
    expect(project.api.data.projects[0]).toMatchObject({ ...settings, entryPoint, playerConfig: widerPlayer(9) })
  })

  it('saving the entry point keeps a new player configuration', async () => {
    const project = await openProject(settings)
    project.api.data.projects = [{ ...project.api.data.projects[0], playerConfig: { ...PLAYER, moveSpeed: 8 } }]
    await project.editor.selectTab('Events')
    await project.editor.clickButton('Game Start')
    await project.editor.click([3, 2])
    await project.editor.wait(500)
    expect(project.api.data.projects[0]).toMatchObject({
      ...settings, entryPoint: { mapId: VILLAGE_ID, x: 3, y: 2 }, playerConfig: { ...PLAYER, moveSpeed: 8 },
    })
  })

  it('clearing the entry point keeps a new player configuration', async () => {
    const project = await openProject(settings)
    project.api.data.projects = [{ ...project.api.data.projects[0], playerConfig: { ...PLAYER, moveSpeed: 8 } }]
    await project.clearEntryPoint()
    expect(project.api.data.projects[0]).toMatchObject({ ...settings, entryPoint: null, playerConfig: { ...PLAYER, moveSpeed: 8 } })
  })
})

describe('TESS-29: when saving fails', () => {
  it('shows it in the player configuration, keeps the input and can try again', async () => {
    const project = await openProject()
    project.api.when(SAVE_PLAYER, { status: 500 })
    await project.savePlayer('9')
    expect(project.editor.openDialogs()).toEqual(['Configure Player'])
    expect(project.editor.hasText('Could not save the player configuration. Check your connection and try again.')).toBe(true)
    expect(project.editor.fieldValue('Width (px)')).toBe('9')

    project.api.when(SAVE_PLAYER, {})
    await project.editor.clickButton('Save Changes')
    await project.editor.wait(500)
    expect(project.editor.openDialogs()).toEqual([])
    expect(project.api.data.projects[0].playerConfig?.collisionBox.width).toBe(9)
  })
})

it('TESS-364: the player dialog keeps the loadout and the equipment', async () => {
  const loadout = { actionBindings: [], ownedItemIds: ['sword'], startingSlots: ['sword', null] as [string, null] }
  const equipment = { revision: 4, items: [{ id: 'sword', name: 'Sword', icon: null, actionSetId: null }], actionSets: [] }
  const project = await openProject({ equipment, playerConfig: { ...PLAYER, loadout } })
  await project.savePlayer('9')

  expect(project.changes()).toEqual([{ method: 'PUT', path: '/api/projects/1/player-config', body: widerPlayer(9) }])
  expect(project.api.data.projects[0]).toMatchObject({ equipment, playerConfig: { ...widerPlayer(9), loadout } })
})
