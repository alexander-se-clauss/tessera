export class InputHandler {
  private readonly held = new Set<string>()
  private readonly justPressed = new Set<string>()
  private readonly handleKeyDown: (e: KeyboardEvent) => void
  private readonly handleKeyUp: (e: KeyboardEvent) => void
  private readonly handleBlur: () => void

  constructor() {
    this.handleKeyDown = (e) => {
      if (e.key === 'Backspace') {
        e.preventDefault()
      }
      if (e.key.toLowerCase() === 'k') {
        e.preventDefault()
      }
      if (!e.repeat) {
        const key = e.key.toLowerCase()
        this.held.add(key)
        this.justPressed.add(key)
      }
    }
    this.handleKeyUp = (e) => {
      this.held.delete(e.key.toLowerCase())
    }
    // The keyup event of a key that is released in another window never arrives here.
    this.handleBlur = () => {
      this.held.clear()
      this.discardPressed()
    }
    window.addEventListener('keydown', this.handleKeyDown)
    window.addEventListener('keyup', this.handleKeyUp)
    window.addEventListener('blur', this.handleBlur)
  }

  isDown(key: 'w' | 'a' | 's' | 'd'): boolean {
    return this.held.has(key)
  }

  isMenuPressed(): boolean {
    if (!this.justPressed.has('backspace')) return false
    this.justPressed.delete('backspace')
    return true
  }

  isActionJustPressed(): boolean {
    if (!this.justPressed.has('k')) return false
    this.justPressed.delete('k')
    return true
  }

  /** Forgets presses that nobody has asked for yet. Held keys stay held. */
  discardPressed(): void {
    this.justPressed.clear()
  }

  destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown)
    window.removeEventListener('keyup', this.handleKeyUp)
    window.removeEventListener('blur', this.handleBlur)
  }
}
