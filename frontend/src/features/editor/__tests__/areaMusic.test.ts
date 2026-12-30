import { act } from 'react'
import { expect, it } from 'vitest'
import { type EditorData, makeAudioClip, OVERWORLD_ID } from './harness/fixtures'
import { renderEditor } from './harness/renderEditor'

const MAP_MUSIC = 'PUT /api/maps/1/music'
const GROUP_MUSIC = `PUT /api/map-groups/${OVERWORLD_ID}/music`
const RENAME = 'PUT /api/maps/1'

const FIGHT_MUSIC = 'PUT /api/maps/1/fight-music'

async function open(change: (data: EditorData) => void = () => {}) {
  const app = await renderEditor({
    data: (data) => {
      data.audioClips.push(makeAudioClip('village', 'Village song', 'music'), makeAudioClip('field', 'Field song', 'music'))
      data.projects[0].sounds = { areaMusic: 'custom:field' }
      change(data)
    },
  })
  const { editor } = app
  return {
    ...app,
    music: () => document.querySelector('[role="dialog"] [role="combobox"]')?.textContent,
    openMap: async () => {
      await editor.openMenu('Maps', 'Map Properties…')
      await editor.wait(300)
    },
  }
}

it('TESS-481: a map inherits, silences and restores its music', async () => {
  const { editor, api, music, openMap } = await open()
  await openMap()
  expect(music()).toBe('Project default (Field song)')
  await editor.chooseInDialog('Off')
  await editor.clickButton('Save')
  await editor.wait(500)
  expect(editor.openDialogs()).toEqual([])
  expect(api.requests(MAP_MUSIC)).toEqual([{ music: 'off' }])

  await openMap()
  expect(music()).toBe('Off')
  await editor.chooseInDialog('Project default (Field song)')
  await editor.clickButton('Save')
  await editor.wait(500)
  expect(api.requests(MAP_MUSIC)).toEqual([{ music: 'off' }, { music: null }])
})

it('TESS-481: shows the music of the group in its maps, and does not send an unchanged one', async () => {
  const { editor, api, music, openMap } = await open((data) => {
    data.maps[0].mapGroupId = OVERWORLD_ID
    data.mapGroups[0].music = 'custom:village'
  })
  await openMap()
  expect(music()).toBe('As in “Overworld” (Village song)')
  await editor.clickButton('Save')
  await editor.wait(500)
  expect(api.requests(RENAME)).toHaveLength(1)
  expect(api.requests(MAP_MUSIC)).toEqual([])
})

it('TESS-481: a group saves its music at once and shows the old one after a failure', async () => {
  const { editor, api } = await open()
  await editor.clickTree('Overworld')
  const field = () => [...document.querySelectorAll('.MuiTextField-root')].find((element) => element.querySelector('.MuiInputLabel-root')?.textContent === 'Music')?.querySelector('[role="combobox"]')
  const choose = async (name: string) => {
    await act(async () => { field()!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })) })
    await editor.wait(300)
    await editor.clickText(name)
    await editor.wait(300)
  }
  await editor.wait(300)
  await choose('Village song')
  expect(api.requests(GROUP_MUSIC)).toEqual([{ music: 'custom:village' }])
  expect(field()?.textContent).toBe('Village song')

  api.when(GROUP_MUSIC, { status: 500 })
  await choose('Off')
  expect(field()?.textContent).toBe('Village song')
  expect(document.body.textContent).toContain('Could not save the music.')
})

it('TESS-509: a map with its own music says what it replaces', async () => {
  const { openMap } = await open((data) => {
    data.maps[0].mapGroupId = OVERWORLD_ID
    data.maps[0].music = 'custom:field'
    data.mapGroups[0].music = 'custom:village'
  })
  await openMap()
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Instead of: As in “Overworld” (Village song)')
})

it('TESS-509: the fight music of a map is kept from before, and can keep the room music or be a track', async () => {
  const { editor, api, openMap } = await open((data) => {
    data.projects[0].sounds = { battleMusic: 'custom:field' }
  })
  const field = () => document.querySelectorAll<HTMLElement>('[role="dialog"] [role="combobox"]')[1]
  const choose = async (name: string) => {
    await act(async () => { field().dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })) })
    await editor.wait(300)
    await act(async () => { [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(({ textContent }) => textContent === name)!.click() })
    await editor.wait(300)
    await editor.clickButton('Save')
    await editor.wait(500)
  }
  await openMap()
  expect(field().textContent).toBe('Project default (Field song)')
  await choose('Keep room music')
  await openMap()
  expect(field().textContent).toBe('Keep room music')
  await choose('Village song')
  expect(api.requests(FIGHT_MUSIC)).toEqual([{ music: 'off' }, { music: 'custom:village' }])
  expect(api.requests(MAP_MUSIC)).toEqual([])
})
