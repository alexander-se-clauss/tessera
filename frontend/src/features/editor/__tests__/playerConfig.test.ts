// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { PlayerConfig } from '../model/types'
import type { EditorData } from './harness/fixtures'
import { editorApi } from '../api/editorApi'
import { HERO_ID } from './harness/fixtures'
import { inputWithCaption, switchWithLabel } from './harness/elements'
import { makePng, stubCanvas } from './harness/canvasStub'
import { renderEditor } from './harness/renderEditor'
import { createSpriteDialogDriver, makeFrame, makeSprite, makeState, setHero } from './harness/spriteDialog'

const SAVE = 'PUT /api/projects/1/player-config'
const NEEDS_SPRITE = 'The player needs a sprite'
const VILLAIN_ID = 31
const FIELDS = ['Width (px)', 'Height (px)', 'Offset X (px)', 'Offset Y (px)']

const CONFIG: PlayerConfig = {
  spriteId: VILLAIN_ID,
  moveSpeed: 5,
  pushDuration: 0.4,
  invincibleDuration: 1.5,
  collisionBox: { width: 8, height: 6, offsetX: 4, offsetY: 3 },
}

/** Opens the dialog of a project with the sprites "Hero" and "Villain". */
async function openPlayerDialog(playerConfig: PlayerConfig | null, changeData?: (data: EditorData) => void) {
  const app = await renderEditor({
    data: (data) => {
      data.projects[0].playerConfig = playerConfig
      setHero(
        data,
        makeSprite(HERO_ID, 'Hero', [
          makeState('walk_up', [makeFrame(48, 0)]),
          makeState('walk_down', [makeFrame(0, 16), makeFrame(16, 16)]),
          makeState('idle', [makeFrame(32, 0)]),
        ]),
        makeSprite(VILLAIN_ID, 'Villain', [makeState('idle', [makeFrame(16, 0)])]),
      )
      changeData?.(data)
    },
  })
  const { api, editor } = app
  const canvas = stubCanvas()
  const open = async () => {
    await editor.openMenu('Player', 'Configure player…')
    await editor.wait(500)
  }
  await open()

  const dialog = () => document.querySelector('[role="dialog"]')!
  const input = (label: string) => inputWithCaption(dialog(), label)
  const speed = () => dialog().querySelector<HTMLInputElement>('input[type="range"]')!
  const change = (element: HTMLInputElement, value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })

  return {
    ...app,
    canvas,
    open,
    fields: () => FIELDS.map((label) => input(label).value),
    fieldInput: input,
    isInvalid: (label: string) => input(label).getAttribute('aria-invalid') === 'true',
    changeField: (label: string, value: string) => change(input(label), value),
    changeSpeed: (value: string) => change(speed(), value),
    changePushDuration: (value: string) => change(dialog().querySelector<HTMLInputElement>('[aria-label="Push duration (s / tile)"]')!, value),
    changeInvincibleTime: (value: string) => change(dialog().querySelector<HTMLInputElement>('[aria-label="Invincible time (s)"]')!, value),
    selectedSprite: () => dialog().querySelector('[role="combobox"]')!.textContent,
    async selectSprite(name: string) {
      await act(async () => {
        dialog().querySelector('[role="combobox"]')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
      })
      const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((element) => element.textContent === name)!
      await act(async () => { option.click() })
      await editor.wait(500)
    },
    /** Buttons with a text. */
    buttons: () => [...dialog().querySelectorAll('button')].map((button) => button.textContent).filter(Boolean),
    message: () => dialog().querySelector('[role="alert"]')?.textContent ?? null,
    focused: () => document.activeElement?.id,
    async save() {
      await editor.clickButton('Save Changes')
      await editor.wait(1000)
    },
    /** Icons of all buttons in the dialog. */
    icons: () => [...dialog().querySelectorAll('button svg')].map((icon) => icon.getAttribute('data-testid')),
    savedConfig: () => api.requests<PlayerConfig>(SAVE).at(-1),
    /** The large preview, followed by the four movement frames. */
    previews: () => [...dialog().querySelectorAll('canvas')].slice(0, 5).map(canvas.sectionsOn),
  }
}

describe('showing the configuration', () => {
  it('suggests default values when nothing is configured', async () => {
    const player = await openPlayerDialog(null)
    expect(player.selectedSprite()).toBe('Hero')
    expect(player.fields()).toEqual(['12', '10', '2', '6'])
    await player.save()

    expect(player.savedConfig()).toEqual({
      spriteId: HERO_ID,
      moveSpeed: 3.5,
      pushDuration: 0.15,
      invincibleDuration: 0.8,
      collisionBox: { width: 12, height: 10, offsetX: 2, offsetY: 6 },
    })
  })

  it('shows the existing configuration and saves it unchanged', async () => {
    const player = await openPlayerDialog(CONFIG)
    expect(player.selectedSprite()).toBe('Villain')
    expect(player.fields()).toEqual(['8', '6', '4', '3'])
    await player.save()

    expect(player.savedConfig()).toEqual(CONFIG)
    expect(player.editor.openDialogs()).toEqual([])
  })

  it('has no buttons without a function', async () => {
    const player = await openPlayerDialog(CONFIG)
    expect(player.icons()).toEqual(['CloseIcon', 'GridOnRoundedIcon', 'ExpandMoreIcon', 'ExpandMoreIcon', 'ExpandMoreIcon', 'ExpandMoreIcon', 'SaveRoundedIcon'])
  })

  it('cannot be saved without a sprite', async () => {
    const player = await openPlayerDialog(null, (data) => {
      data.tilesets = data.tilesets.filter((tileset) => tileset.assetType !== 'character')
    })
    expect(player.editor.hasText(NEEDS_SPRITE)).toBe(true)
    expect(player.buttons()).toEqual(['Import sprite', 'Cancel'])
  })

  it('previews the idle state and the walk animation', async () => {
    const player = await openPlayerDialog({ ...CONFIG, spriteId: HERO_ID })
    expect(player.previews()).toEqual(['32,0', '0,16', '16,16', '0,16', '16,16'].map((position) => `/assets/30.png ${position} 16x16`))

    await player.selectSprite('Villain')
    expect(player.previews()).toEqual(Array(5).fill('/assets/31.png 16,0 16x16'))
  })

  it('requires a choice when the configured sprite no longer exists', async () => {
    const player = await openPlayerDialog({ ...CONFIG, spriteId: 99 })
    expect(player.selectedSprite()).toBe('Choose a sprite')
    expect(player.message()).toBe('The configured sprite no longer exists. Choose another one.')
    expect(player.previews()).toEqual([])
    await player.save()
    expect(player.api.requests(SAVE)).toEqual([])
    expect(player.focused()).toBe('player-field-spriteId')

    await player.selectSprite('Villain')
    expect(player.message()).toBeNull()
    expect(player.previews()[0]).toBe('/assets/31.png 16,0 16x16')
    await player.save()
    expect(player.savedConfig()?.spriteId).toBe(VILLAIN_ID)
  })

  it('cannot be saved when the configured sprite is missing and there is no other', async () => {
    const player = await openPlayerDialog({ ...CONFIG, spriteId: 99 }, (data) => {
      data.tilesets = data.tilesets.filter((tileset) => tileset.assetType !== 'character')
    })
    expect(player.editor.hasText('The configured sprite no longer exists. Import a new one to continue.')).toBe(true)
    expect(player.buttons()).toEqual(['Import sprite', 'Cancel'])
  })

  it('keeps the selected sprite when the image of the previous one arrives last', async () => {
    const player = await openPlayerDialog(null)
    player.canvas.hold('/assets/31.png')
    await player.selectSprite('Villain')
    await player.selectSprite('Hero')
    expect(player.previews()[0]).toBe('/assets/30.png 32,0 16x16')

    player.canvas.release('/assets/31.png')
    expect(player.selectedSprite()).toBe('Hero')
    expect(player.previews()[0]).toBe('/assets/30.png 32,0 16x16')
  })
})

describe('changing the configuration', () => {
  it('saves all values, and no other project settings', async () => {
    const player = await openPlayerDialog(CONFIG)
    await player.selectSprite('Hero')
    await player.changeSpeed('7.5')
    for (const [index, label] of FIELDS.entries()) await player.changeField(label, String(index + 1))
    await player.save()

    expect(player.api.requests(SAVE)).toEqual([{
      spriteId: HERO_ID,
      moveSpeed: 7.5,
      pushDuration: 0.4,
      invincibleDuration: 1.5,
      collisionBox: { width: 1, height: 2, offsetX: 3, offsetY: 4 },
    }])
  })

  it('shows the saved values when it is opened again', async () => {
    const player = await openPlayerDialog(CONFIG)
    await player.changeField('Width (px)', '9')
    await player.save()
    await player.open()
    expect(player.fields()).toEqual(['9', '6', '4', '3'])
  })

  it('discards the changes with "Cancel"', async () => {
    const player = await openPlayerDialog(CONFIG)
    await player.changeField('Width (px)', '9')
    await player.editor.clickButton('Cancel')
    await player.editor.wait(500)
    await player.open()

    expect(player.fields()).toEqual(['8', '6', '4', '3'])
    expect(player.api.requests(SAVE)).toEqual([])
  })

  it('stores the push duration', async () => {
    const player = await openPlayerDialog(CONFIG)
    expect(player.editor.hasText('0.40 s/tile')).toBe(true)
    await player.changePushDuration('0.6')
    expect(player.editor.hasText('0.60 s/tile')).toBe(true)
    await player.save()
    expect(player.savedConfig()).toEqual({ ...CONFIG, pushDuration: 0.6 })
  })

  it('TESS-411: stores the invincible time', async () => {
    const player = await openPlayerDialog(CONFIG)
    expect(player.editor.hasText('1.5 s')).toBe(true)
    await player.changeInvincibleTime('2.5')
    expect(player.editor.hasText('2.5 s')).toBe(true)
    await player.save()
    expect(player.savedConfig()).toEqual({ ...CONFIG, invincibleDuration: 2.5 })
  })

  it('describes the speed', async () => {
    const player = await openPlayerDialog(CONFIG)
    for (const [speed, extremes] of [['2.4', 1], ['2.5', 0], ['6', 0], ['6.1', 1]] as const) {
      await player.changeSpeed(speed)
      expect(player.editor.hasText('Normal'), speed).toBe(extremes === 0)
      // "Slow" and "Fast" also label both ends of the slider.
      const shown = [...document.querySelectorAll('p')].map((element) => element.textContent).filter((text) => text === (Number(speed) < 4 ? 'Slow' : 'Fast'))
      expect(shown, speed).toHaveLength(1 + extremes)
    }
  })

  // Which values are invalid is tested in `playerConfigForm.test.ts`.
  it('cannot be saved while one of the fields is invalid', async () => {
    const player = await openPlayerDialog(CONFIG)
    for (const label of FIELDS) {
      for (const invalid of ['', '257']) {
        await player.changeField(label, invalid)
        expect(FIELDS.filter(player.isInvalid)).toEqual([label])
        await player.save()
        expect(player.api.requests(SAVE)).toEqual([])
        expect(document.activeElement).toBe(player.fieldInput(label))
      }
      await player.changeField(label, '256')
      expect(FIELDS.filter(player.isInvalid)).toEqual([])
    }
    await player.save()
    expect(player.api.requests(SAVE)).toHaveLength(1)
  })

  it.each([['a frame of 16 px', 16, 9], ['a larger frame', 32, 4]])('TESS-251: resizes the collision box in the preview, with %s', async (_name, size, scale) => {
    const player = await openPlayerDialog(CONFIG, (data) => {
      const sprite = data.tilesets.find(({ id }) => id === VILLAIN_ID)!
      sprite.metadata = { ...sprite.metadata, states: [makeState('idle', [makeFrame(0, 0, { pixelW: size, pixelH: size })])] }
    })
    const mouse = (target: EventTarget, type: string, clientX: number, clientY: number) => act(async () => {
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY }))
    })
    const drag = async (handle: string, x: number, y: number) => {
      await mouse(document.querySelector(`[data-testid="resize-${handle}"]`)!, 'mousedown', 100, 100)
      await mouse(window, 'mousemove', 100 + x * scale, 100 + y * scale)
      await mouse(window, 'mouseup', 100 + x * scale, 100 + y * scale)
      // After the button was released, the mouse changes nothing.
      await mouse(window, 'mousemove', 0, 0)
    }
    const shown = () => {
      const { width, height, left, top } = document.querySelector<HTMLElement>('[data-testid="collision-box"]')!.style
      return [width, height, left, top].map((value) => String(Number.parseFloat(value) / scale))
    }
    await drag('bottom-right', 2.4, 3)
    expect(player.fields()).toEqual(['10', '9', '4', '3'])
    await drag('top-left', -20, 1)
    expect(player.fields()).toEqual(['14', '8', '0', '4'])
    expect(shown()).toEqual(player.fields())

    // An invalid field gets the value that the preview shows for it.
    await player.changeField('Width (px)', '')
    await drag('bottom', 0, 2)
    expect(player.fields()).toEqual(shown())
    await player.save()
    expect(player.savedConfig()?.collisionBox).toEqual({ width: 12, height: 10, offsetX: 0, offsetY: 4 })
  })

  it('TESS-443: shows the lower half of the collision box as walking area until it is changed, then saves and loads it', async () => {
    const player = await openPlayerDialog(CONFIG)
    const names = FIELDS.map((label) => `Walking area: ${label}`)
    const area = () => names.map((label) => player.fieldInput(label).value)
    expect(area()).toEqual(['8', '3', '4', '6'])
    await player.changeField('Height (px)', '10')
    expect(area()).toEqual(['8', '5', '4', '8'])

    await player.changeField(names[1], '0')
    await player.save()
    expect(player.api.requests(SAVE)).toEqual([])
    expect(document.activeElement).toBe(player.fieldInput(names[1]))

    await player.changeField(names[1], '4')
    await player.save()
    expect(player.savedConfig()).toEqual({ ...CONFIG, collisionBox: { ...CONFIG.collisionBox, height: 10 }, walkingArea: { width: 8, height: 4, offsetX: 4, offsetY: 8 } })
    await player.open()
    expect(area()).toEqual(['8', '4', '4', '8'])
    // It no longer follows the collision box.
    await player.changeField('Height (px)', '20')
    expect(area()).toEqual(['8', '4', '4', '8'])
  })

  it('TESS-443: resizes the walking area in the preview after it was chosen', async () => {
    const player = await openPlayerDialog(CONFIG)
    const mouse = (target: EventTarget, type: string, clientY: number) => act(async () => {
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 0, clientY }))
    })
    const handles = () => ['collision-box', 'walking-area'].map((id) => document.querySelectorAll(`[data-testid="${id}"] [data-testid^="resize-"]`).length)
    expect(handles()).toEqual([8, 0])
    // The group of the inspector has the same name.
    await act(async () => { document.querySelectorAll<HTMLElement>('[aria-label="Box to resize"] button')[1].click() })
    expect(handles()).toEqual([0, 8])
    await mouse(document.querySelector('[data-testid="resize-bottom"]')!, 'mousedown', 0)
    // 9 px on the screen are one pixel of the sprite.
    await mouse(window, 'mousemove', 18)
    await mouse(window, 'mouseup', 18)
    await player.save()
    expect(player.savedConfig()).toEqual({ ...CONFIG, walkingArea: { width: 8, height: 5, offsetX: 4, offsetY: 6 } })
  })

  it('TESS-441: turns swimming on and off, and shows it as off for older data', async () => {
    const player = await openPlayerDialog(CONFIG)
    const canSwim = () => switchWithLabel(document.querySelector('[role="dialog"]')!, 'Can swim')
    const toggle = () => act(async () => { canSwim().click() })
    expect(canSwim().checked).toBe(false)
    await toggle()
    await player.save()
    expect(player.savedConfig()).toEqual({ ...CONFIG, canSwim: true })
    await player.open()
    expect(canSwim().checked).toBe(true)
    await toggle()
    await player.save()
    expect(player.savedConfig()).toEqual(CONFIG)
  })

  it('saves the values it shows', async () => {
    const player = await openPlayerDialog(CONFIG)
    for (const [index, value] of ['1', '256', '0', '256'].entries()) await player.changeField(FIELDS[index], value)
    await player.save()
    expect(player.savedConfig()?.collisionBox).toEqual({ width: 1, height: 256, offsetX: 0, offsetY: 256 })
  })

  it('keeps the changes when saving fails', async () => {
    const player = await openPlayerDialog(CONFIG)
    player.api.when(SAVE, { status: 500 })
    await player.changeField('Width (px)', '9')
    await player.save()

    expect(player.editor.openDialogs()).toEqual(['Configure Player'])
    expect(player.fields()).toEqual(['9', '6', '4', '3'])
  })

  it('keeps the changes when the sprites are loaded again', async () => {
    const player = await openPlayerDialog(CONFIG)
    await player.changeField('Width (px)', '9')
    player.api.data.tilesets = player.api.data.tilesets.map((tileset) => ({ ...tileset, name: `${tileset.name} 2` }))
    await act(async () => { player.store.dispatch(editorApi.util.invalidateTags(['Tileset'])) })
    await player.editor.wait(500)

    expect(player.selectedSprite()).toBe('Villain 2')
    expect(player.fields()).toEqual(['9', '6', '4', '3'])
  })

  it('selects the first sprite when the sprites arrive after opening', async () => {
    const player = await openPlayerDialog(null, (data) => { data.tilesets = data.tilesets.filter((tileset) => tileset.assetType !== 'character') })
    expect(player.editor.hasText(NEEDS_SPRITE)).toBe(true)
    player.api.data.tilesets.push(makeSprite(VILLAIN_ID, 'Villain', [makeState('idle', [makeFrame(16, 0)])]))
    await act(async () => { player.store.dispatch(editorApi.util.invalidateTags(['Tileset'])) })
    await player.editor.wait(500)

    expect(player.selectedSprite()).toBe('Villain')
    await player.save()
    expect(player.savedConfig()?.spriteId).toBe(VILLAIN_ID)
  })
})

describe('importing the first sprite', () => {
  const PLAY = 'Save and Play'

  /** Opens the dialog of a project without sprites, with Play or the menu. */
  async function openWithoutSprites({ fromPlay, playerConfig = null }: { fromPlay: boolean; playerConfig?: PlayerConfig | null }) {
    const app = await renderEditor({
      data: (data) => {
        data.projects[0].playerConfig = playerConfig
        data.tilesets = data.tilesets.filter((tileset) => tileset.assetType === 'environment')
      },
    })
    stubCanvas({ sizes: { 'blob:sheet.png': { width: 64, height: 32 } } })
    const { editor } = app
    if (fromPlay) await editor.clickButton('Play')
    else await editor.openMenu('Player', 'Configure player…')
    await editor.wait(500)
    const sprite = createSpriteDialogDriver(editor)
    return {
      ...app,
      sprite,
      async importKnight() {
        await editor.clickButton('Import sprite')
        await editor.wait(500)
        expect(editor.openDialogs().toSorted()).toEqual(['Configure Player', 'Import sprite'])
        await sprite.chooseFile(makePng('Knight.png'))
        await sprite.clickSheet([16, 0])
        await editor.clickButton('Save')
        await editor.wait(1000)
        expect(editor.openDialogs()).toEqual(['Configure Player'])
        return app.api.data.tilesets.find((tileset) => tileset.name === 'Knight')!.id
      },
      selected: () => document.querySelector('[role="dialog"] [role="combobox"]')?.textContent,
    }
  }

  it('gets from Play to the running preview without the menu', async () => {
    const player = await openWithoutSprites({ fromPlay: true })
    const spriteId = await player.importKnight()
    expect(player.selected()).toBe('Knight')

    // Images that never load, because the canvas of the harness is not enough for the engine.
    vi.stubGlobal('Image', class {})
    await player.editor.clickButton(PLAY)
    await player.editor.wait(1000)
    expect(player.api.requests<PlayerConfig>(SAVE)).toMatchObject([{ spriteId }])
    expect(player.editor.openDialogs()).toEqual([])
    expect(player.editor.hasButton('Pause')).toBe(true)
  })

  it('does not start the preview when the dialog was opened from the menu', async () => {
    const player = await openWithoutSprites({ fromPlay: false })
    await player.importKnight()
    await player.editor.clickButton('Save Changes')
    await player.editor.wait(1000)
    expect(player.editor.openDialogs()).toEqual([])
    expect(player.editor.hasButton('Play')).toBe(true)
  })

  it('selects the new sprite instead of a configured one that no longer exists', async () => {
    const player = await openWithoutSprites({ fromPlay: true, playerConfig: { ...CONFIG, spriteId: 99 } })
    await player.importKnight()
    expect(player.selected()).toBe('Knight')
  })

  it('returns to the player when the import is cancelled', async () => {
    const player = await openWithoutSprites({ fromPlay: true })
    await player.editor.clickButton('Import sprite')
    await player.editor.wait(500)
    await player.sprite.pressEscape()
    await player.editor.wait(500)
    expect(player.editor.openDialogs()).toEqual(['Configure Player'])
    expect(player.editor.hasText(NEEDS_SPRITE)).toBe(true)
  })

  it('stays open without starting when saving fails after Play', async () => {
    const player = await openWithoutSprites({ fromPlay: true })
    await player.importKnight()
    player.api.when(SAVE, { status: 500 })
    await player.editor.clickButton(PLAY)
    await player.editor.wait(1000)
    expect(player.editor.openDialogs()).toEqual(['Configure Player'])
    expect(player.editor.hasButton('Pause')).toBe(false)
  })

  it('does not ask for a sprite while the list could not be loaded', async () => {
    const { editor } = await renderEditor({ data: (data) => { data.projects[0].playerConfig = null }, api: (api) => api.when('GET /api/projects/1/tilesets', { status: 500 }) })
    await editor.openMenu('Player', 'Configure player…')
    await editor.wait(500)
    expect(editor.hasText(NEEDS_SPRITE)).toBe(false)
  })
})
