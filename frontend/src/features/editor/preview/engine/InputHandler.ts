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
    return this.justPressed.delete(CONTROLS.menu)
  }

  isActionJustPressed(): boolean {
    return this.justPressed.delete(CONTROLS.interact)
  }

  /** The slot whose item the player wants to use. If both keys were pressed, the first slot counts. */
  takeSlotPress(): SlotIndex | null {
    const pressed = SLOTS.filter((slot) => this.justPressed.delete(CONTROLS.useSlot[slot]))
    return pressed[0] ?? null
  }

  /** What was pressed for the item menu since the last call. */
  takeMenuPresses(): { step: -1 | 0 | 1; slots: SlotIndex[] } {
    const left = this.justPressed.delete(CONTROLS.move.left)
    const right = this.justPressed.delete(CONTROLS.move.right)
    return {
      step: left === right ? 0 : left ? -1 : 1,
      slots: SLOTS.filter((slot) => this.justPressed.delete(CONTROLS.assignSlot[slot])),
    }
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
