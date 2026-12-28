import { act } from 'react'
import { onTestFinished, vi } from 'vitest'

/** Replaces `Audio`, which happy-dom cannot play. Every created element is recorded. */
export function stubAudio() {
  const elements: FakeAudio[] = []
  let isRejecting = false

  class FakeAudio {
    loop = false
    isPlaying = false
    onended: (() => void) | null = null
    onerror: (() => void) | null = null
    readonly src: string
    constructor(src: string) {
      this.src = src
      elements.push(this)
    }
    play() {
      if (isRejecting) return Promise.reject(new Error('not supported'))
      this.isPlaying = true
      return Promise.resolve()
    }
    pause() { this.isPlaying = false }
  }

  const original = globalThis.Audio
  vi.stubGlobal('Audio', FakeAudio)
  onTestFinished(() => { globalThis.Audio = original })
  return {
    elements,
    /** The files that can be heard right now. */
    playing: () => elements.filter(({ isPlaying }) => isPlaying).map(({ src }) => src),
    rejectAll: () => { isRejecting = true },
    /** The last clip reaches its end. */
    end: () => act(async () => { elements.at(-1)!.isPlaying = false; elements.at(-1)!.onended?.() }),
  }
}
