import { CONTROLS, SLOTS } from './controls'
import { drawHearts } from './hearts'
import { type ItemEntry, ItemMenu } from './ItemMenu'
import type { PlayerState } from './PlayerState'

const PANEL = { x: 4, y: 18, width: 152, height: 124 }
const LEFT = 10
const RIGHT = 150
/** Outer size of a slot or cell. An icon has 16×16 px. */
const CELL = 18
const CELLS_PER_PAGE = 8
const ICON = 16

export class MenuRenderer {
  private readonly ctx: CanvasRenderingContext2D
  private readonly playerState: PlayerState
  private readonly itemMenu: ItemMenu
  private activeMapGroupId: number | null

  constructor(ctx: CanvasRenderingContext2D, playerState: PlayerState, activeMapGroupId: number | null, itemMenu = new ItemMenu(playerState)) {
    this.ctx = ctx
    this.playerState = playerState
    this.activeMapGroupId = activeMapGroupId
    this.itemMenu = itemMenu
  }

  setActiveMapGroupId(mapGroupId: number | null): void {
    this.activeMapGroupId = mapGroupId
  }

  render(): void {
    const ctx = this.ctx
    ctx.fillStyle = 'rgba(0,0,0,0.5)'
    ctx.fillRect(0, 16, 160, 128)

    ctx.fillStyle = 'rgba(13,17,23,0.92)'
    ctx.fillRect(PANEL.x, PANEL.y, PANEL.width, PANEL.height)
    this.strokeBox(PANEL.x, PANEL.y, PANEL.width, PANEL.height, 'rgba(255,255,255,0.15)')

    ctx.textBaseline = 'top'
    this.text('PLAYER', LEFT, 22, 'rgba(255,255,255,0.5)', 'left', 8)
    const { health } = this.playerState
    this.text(`${health.currentHalfHearts / 2} / ${health.maxHalfHearts / 2} hearts`, RIGHT, 22, 'rgba(214,222,232,0.82)', 'right')
    drawHearts(ctx, health, { x: LEFT, y: 32, size: 6, stepX: 8, stepY: 8 })

    this.renderStats()
    this.renderSlots()
    this.renderItems()

    ctx.strokeStyle = 'rgba(255,255,255,0.12)'
    ctx.beginPath()
    ctx.moveTo(LEFT, 127)
    ctx.lineTo(RIGHT, 127)
    ctx.stroke()
    this.text('BACKSPACE to close', 80, 131, 'rgba(255,255,255,0.35)', 'center')
  }

  private renderStats(): void {
    const keyCount = this.activeMapGroupId == null ? 0 : this.playerState.inventory.smallKeys[this.activeMapGroupId] ?? 0
    const bossKey = this.activeMapGroupId == null ? false : this.playerState.inventory.bossKeys[this.activeMapGroupId] ?? false
    this.renderRow(49, '◇ Rupees', String(this.playerState.inventory.rupees))
    this.renderRow(57, '+ Keys', String(keyCount))
    this.renderRow(65, '+ Boss key', bossKey ? 'Yes' : 'No')
  }

  private renderRow(y: number, label: string, value: string): void {
    this.text(label, LEFT, y, 'rgba(214,222,232,0.78)')
    this.text(value, RIGHT, y, '#d6dee8', 'right')
  }

  /** Each slot has the button that uses it on its left. */
  private renderSlots(): void {
    const width = 60
    for (const slot of SLOTS) {
      const left = LEFT + slot * 72
      const x = left + 8
      const itemId = this.playerState.inventory.equipment[slot]
      this.text(CONTROLS.useSlot[slot].toUpperCase(), left, 80, 'rgba(255,255,255,0.5)')
      this.strokeBox(x, 75, width, CELL, 'rgba(255,255,255,0.2)')
      if (itemId === null) {
        this.text('Empty', x + width / 2, 80, 'rgba(255,255,255,0.34)', 'center')
        continue
      }
      const item = this.itemMenu.entry(itemId)
      this.renderIcon(item, x + 1, 76)
      const nameX = x + (item.icon ? CELL + 1 : 3)
      this.text(this.shorten(item.name, x + width - 2 - nameX), nameX, 80, '#d6dee8')
    }
  }

  private renderItems(): void {
    const { entries, selectedIndex } = this.itemMenu
    const selected = entries[selectedIndex]
    if (!selected) return
    const start = Math.floor(selectedIndex / CELLS_PER_PAGE) * CELLS_PER_PAGE
    entries.slice(start, start + CELLS_PER_PAGE).forEach((item, index) => {
      const x = LEFT - 2 + index * CELL
      this.strokeBox(x, 96, CELL, CELL, item === selected ? '#5d9eff' : 'rgba(255,255,255,0.12)')
      if (item.icon) this.renderIcon(item, x + 1, 97)
      else this.text(item.name.slice(0, 1).toUpperCase(), x + CELL / 2, 102, '#d6dee8', 'center')
    })
    const { move, assignSlot } = CONTROLS
    const help = `${move.left}/${move.right} select  ${assignSlot.join('/')} equip`.toUpperCase()
    this.text(this.shorten(selected.name, 44), LEFT, 118, '#d6dee8')
    this.text(help, RIGHT, 118, 'rgba(255,255,255,0.35)', 'right')
  }

  /** In the middle of an area of 16×16 px. Larger icons are scaled down. */
  private renderIcon({ icon }: ItemEntry, x: number, y: number): void {
    if (!icon || icon.width === 0 || icon.height === 0) return
    const scale = Math.min(1, ICON / icon.width, ICON / icon.height)
    const width = Math.max(1, Math.round(icon.width * scale))
    const height = Math.max(1, Math.round(icon.height * scale))
    this.ctx.imageSmoothingEnabled = false
    this.ctx.drawImage(icon, 0, 0, icon.width, icon.height, x + Math.floor((ICON - width) / 2), y + Math.floor((ICON - height) / 2), width, height)
  }

  private strokeBox(x: number, y: number, width: number, height: number, color: string): void {
    this.ctx.strokeStyle = color
    this.ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1)
  }

  private text(text: string, x: number, y: number, color: string, align: CanvasTextAlign = 'left', size = 7): void {
    this.ctx.font = `${size}px monospace`
    this.ctx.textAlign = align
    this.ctx.fillStyle = color
    this.ctx.fillText(text, x, y)
  }

  private shorten(text: string, maxWidth: number): string {
    this.ctx.font = '7px monospace'
    if (this.ctx.measureText(text).width <= maxWidth) return text
    let length = text.length - 1
    while (length > 0 && this.ctx.measureText(`${text.slice(0, length)}…`).width > maxWidth) length -= 1
    return `${text.slice(0, length)}…`
  }
}
