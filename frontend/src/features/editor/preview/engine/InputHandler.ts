import { CONTROLS, type SlotIndex, SLOTS } from './controls'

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
      if (e.key.toLowerCase() === CONTROLS.interact) {
        e.preventDefault()
      }
      if (!e.repeat) {
        const key = e.key.toLowerCase()
        // Enter on a button of the preview, such as "Show contacts", belongs to this button.
        if (key === CONTROLS.confirm && e.target instanceof HTMLElement && e.target.closest('button')) return
        this.held.add(key)
        this.justPressed.add(key)
      }
    }
    this.handleKeyUp = (e) => {
      this.held.delete(e.key.toLowerCase())
    }
    // The keyup event of a key that is released in another window never arrives here.
    this.handleBlur = () => this.clear()
    window.addEventListener('keydown', this.handleKeyDown)
    window.addEventListener('keyup', this.handleKeyUp)
    window.addEventListener('blur', this.handleBlur)
  }

  isDown(key: 'w' | 'a' | 's' | 'd'): boolean {
    return this.held.has(key)
  }

  isMenuPressed(): boolean {
    return this.justPressed.has(CONTROLS.menu)
  }

  isActionJustPressed(): boolean {
    return this.justPressed.delete(CONTROLS.interact)
  }

  /** The slot whose item the player wants to use. If both keys were pressed, the first slot counts. */
  takeSlotPress(): SlotIndex | null {
    const pressed = SLOTS.filter((slot) => this.justPressed.delete(CONTROLS.useSlot[slot]))
    return pressed[0] ?? null
  }

  /** All keys that were pressed since the last call, in this order. Nobody else gets them afterwards. */
  takePressed(): string[] {
    const keys = [...this.justPressed]
    this.justPressed.clear()
    return keys
  }

  /** Forgets presses that nobody has asked for yet. Held keys stay held. */
  discardPressed(): void {
    this.justPressed.clear()
  }

  /** Held keys count as released until they are pressed again. */
  release(keys: string[]): void {
    for (const key of keys) this.held.delete(key)
  }

  clear(): void {
    this.held.clear()
    this.discardPressed()
  }

  destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown)
    window.removeEventListener('keyup', this.handleKeyUp)
    window.removeEventListener('blur', this.handleBlur)
  }
}
