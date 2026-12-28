import { act } from 'react'
import { expect, it } from 'vitest'
import { stubAudio } from './harness/audioStub'
import { required } from './harness/elements'
import { makeAudioClip } from './harness/fixtures'
import { renderEditor } from './harness/renderEditor'

const VILLAGE = '/assets/projects/1/audio/village.mp3'
const CAVE = '/assets/projects/1/audio/cave.mp3'
const UPLOADS = 'POST /api/projects/1/audio-clips'

async function openLibrary() {
  const audio = stubAudio()
  const result = await renderEditor({
    data: (data) => {
      data.audioClips.push(makeAudioClip('village', 'Village', 'music'), makeAudioClip('cave', 'Cave', 'music'), makeAudioClip('key', 'Key', 'effect'))
    },
  })
  await result.editor.openMenu('Assets', 'Music & Sounds…')
  await result.editor.wait(300)
  return { ...result, audio }
}

/** Chooses a file in the upload field of the dialog. */
async function upload(name: string, size = 10) {
  const input = required(document.querySelector<HTMLInputElement>('[role="dialog"] input[type="file"]'), 'upload field')
  const file = new File(['x'], name)
  Object.defineProperty(file, 'size', { value: size })
  Object.defineProperty(input, 'files', { configurable: true, value: [file] })
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
}

const dialogText = () => document.querySelector('[role="dialog"]')?.textContent ?? ''

it('TESS-478: uploads music and effects separately and shows them after opening the dialog again', async () => {
  const { editor, api } = await openLibrary()
  expect(dialogText()).toContain('Village')
  expect(dialogText()).not.toContain('Key')
  await upload('Forest.mp3')
  await editor.wait(300)
  await editor.clickButton('Effects')
  await upload('coin.wav')
  await editor.wait(300)
  expect(api.requests(UPLOADS)).toEqual([{ kind: 'music', file: 'Forest.mp3' }, { kind: 'effect', file: 'coin.wav' }])
  expect(dialogText()).toContain('coin')
  expect(dialogText()).not.toContain('Forest')

  await editor.clickButton('Close')
  await editor.wait(500)
  await editor.openMenu('Assets', 'Music & Sounds…')
  await editor.wait(300)
  await editor.clickButton('Music')
  expect(editor.hasButton('Play Forest')).toBe(true)
})

it('TESS-478: explains a rejected file and does not send one that is too large', async () => {
  const { editor, api } = await openLibrary()
  api.when(UPLOADS, { status: 400, body: { message: 'The file is not supported.' } })
  await upload('notes.mp3')
  await editor.wait(300)
  expect(dialogText()).toContain('Could not upload the file. The file is not supported.')
  await upload('long.mp3', 11 * 1024 * 1024)
  await editor.wait(300)
  expect(dialogText()).toContain('The file is larger than 10 MB.')
  expect(api.requests(UPLOADS)).toHaveLength(1)
})

it('TESS-478: plays one clip at a time until it is stopped or the dialog closes', async () => {
  const { editor, audio } = await openLibrary()
  await editor.clickButton('Play Village')
  expect(audio.playing()).toEqual([VILLAGE])
  expect(audio.elements[0].loop).toBe(true)
  await editor.clickButton('Play Cave')
  expect(audio.playing()).toEqual([CAVE])
  await editor.clickButton('Stop Cave')
  expect(audio.playing()).toEqual([])

  await editor.clickButton('Effects')
  await editor.clickButton('Play Key')
  expect(audio.elements.at(-1)!.loop).toBe(false)
  await audio.end()
  expect(editor.hasButton('Play Key')).toBe(true)

  await editor.clickButton('Play Key')
  await editor.clickButton('Close')
  expect(audio.playing()).toEqual([])
})

it('TESS-478: says when the browser cannot play a clip', async () => {
  const { editor, audio } = await openLibrary()
  audio.rejectAll()
  await editor.clickButton('Play Village')
  expect(dialogText()).toContain('This browser cannot play the file.')
  expect(editor.hasButton('Play Village')).toBe(true)
})

it('TESS-478: renames a clip without a new reference', async () => {
  const { editor, api } = await openLibrary()
  await editor.clickButton('Rename Village')
  await editor.wait(300)
  await editor.typeInto('Name of Village', 'Old village')
  await editor.pressKeyIn('Name of Village', 'Enter')
  await editor.wait(300)
  expect(api.requests('PUT /api/audio-clips/village')).toEqual([{ name: 'Old village' }])
  expect(editor.hasButton('Play Old village')).toBe(true)
  expect(api.data.audioClips[0].reference).toBe('custom:village')
})

it('TESS-478: Escape cancels only the rename', async () => {
  const { editor, api } = await openLibrary()
  await editor.clickButton('Rename Village')
  await editor.wait(300)
  await editor.typeInto('Name of Village', 'Other')
  await editor.pressKeyIn('Name of Village', 'Escape')
  await editor.wait(500)
  expect(editor.openDialogs()).toEqual(['Music & sounds'])
  expect(editor.hasButton('Play Village')).toBe(true)
  expect(api.requests('PUT /api/audio-clips/village')).toEqual([])
})

it('TESS-478: deletes a clip after a confirmation, and keeps one that is still used', async () => {
  const { editor, api, audio } = await openLibrary()
  await editor.clickButton('Play Village')
  await editor.clickButton('Options of Village')
  await editor.clickMenuItem('Delete')
  expect(api.requests('DELETE /api/audio-clips/village')).toEqual([])
  await editor.clickMenuItem('Delete this sound?')
  await editor.wait(500)
  expect(editor.hasButton('Play Village')).toBe(false)
  expect(audio.playing()).toEqual([])

  api.when('DELETE /api/audio-clips/cave', { status: 409, body: { message: '"Cave" is still used here: Map group Caves.' } })
  await editor.clickButton('Options of Cave')
  await editor.clickMenuItem('Delete')
  await editor.clickMenuItem('Delete this sound?')
  await editor.wait(500)
  expect(dialogText()).toContain('Map group Caves')
  expect(editor.hasButton('Play Cave')).toBe(true)
})
