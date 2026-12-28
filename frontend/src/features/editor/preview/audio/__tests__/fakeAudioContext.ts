/** Records what a real `AudioContext` would play. The content of a file is its name. */
export class FakeSource {
  buffer: { name: string } | null = null
  loop = false
  isPlaying = false
  onended: (() => void) | null = null
  output: FakeGain | null = null
  connect(output: FakeGain) { this.output = output }
  disconnect() { this.output = null }
  start() { this.isPlaying = true }
  stop() { this.isPlaying = false }
  /** The end of the file. */
  end() {
    this.isPlaying = false
    this.onended?.()
  }
}

class FakeGain {
  gain = { value: 1 }
  connect() {}
}

export class FakeAudioContext {
  state: 'suspended' | 'running' | 'closed' = 'suspended'
  readonly destination = {}
  readonly sources: FakeSource[] = []
  readonly gains: FakeGain[] = []
  /** Whether the user did something on the page. */
  isAllowed: boolean
  constructor(isAllowed = true) { this.isAllowed = isAllowed }

  createGain() {
    const gain = new FakeGain()
    this.gains.push(gain)
    return gain
  }
  createBufferSource() {
    const source = new FakeSource()
    this.sources.push(source)
    return source
  }
  async decodeAudioData(data: ArrayBuffer) {
    const name = new TextDecoder().decode(data)
    if (name === 'damaged') throw new Error('cannot decode')
    return { name }
  }
  resume() {
    if (!this.isAllowed) return new Promise<void>(() => {})
    this.state = 'running'
    return Promise.resolve()
  }
  suspend() {
    this.state = 'suspended'
    return Promise.resolve()
  }
  close() {
    this.state = 'closed'
    return Promise.resolve()
  }

  /** The names of the files that play, with their volume. */
  playing() {
    return this.sources.filter(({ isPlaying }) => isPlaying).map(({ buffer, output }) => ({ name: buffer!.name, volume: output!.gain.value }))
  }
  names() {
    return this.playing().map(({ name }) => name)
  }
}
