import { drawHearts, heartsAreSummarized } from './hearts'
import type { PlayerState } from './PlayerState'

export class HudRenderer {
  private readonly ctx: CanvasRenderingContext2D
  private readonly playerState: PlayerState
  private activeMapGroupId: number | null

  constructor(ctx: CanvasRenderingContext2D, playerState: PlayerState, activeMapGroupId: number | null) {
    this.ctx = ctx
    this.playerState = playerState
    this.activeMapGroupId = activeMapGroupId
  }

  setActiveMapGroupId(mapGroupId: number | null): void {
    this.activeMapGroupId = mapGroupId
  }

  render(): void {
    this.ctx.fillStyle = '#0d1117'
    this.ctx.fillRect(0, 0, 160, 16)
    this.renderHearts()
    this.renderKeys()
    this.renderRupees()
  }

  private renderHearts(): void {
    const { health } = this.playerState
    drawHearts(this.ctx, health, { x: 2, y: 4, size: 5, stepX: 6, stepY: 7 })
    if (!heartsAreSummarized(health)) return
    this.ctx.fillStyle = '#d6dee8'
    this.ctx.font = '8px monospace'
    this.ctx.textAlign = 'left'
    this.ctx.textBaseline = 'top'
    this.ctx.fillText(`${health.currentHalfHearts / 2}/${health.maxHalfHearts / 2}`, 10, 4)
  }

  private renderKeys(): void {
    if (this.activeMapGroupId == null) return
    const count = this.playerState.inventory.smallKeys[this.activeMapGroupId] ?? 0
    if (count <= 0) return
    this.ctx.fillStyle = '#d8c06a'
    this.ctx.fillRect(110, 6, 5, 1)
    this.ctx.fillRect(112, 4, 1, 5)
    this.ctx.font = '8px monospace'
    this.ctx.textAlign = 'left'
    this.ctx.textBaseline = 'top'
    this.ctx.fillText(String(count), 118, 4)
  }

  private renderRupees(): void {
    this.ctx.fillStyle = '#58d7d7'
    this.ctx.fillRect(129, 6, 1, 1)
    this.ctx.fillRect(128, 7, 3, 1)
    this.ctx.fillRect(129, 8, 1, 1)
    this.ctx.font = '8px monospace'
    this.ctx.textAlign = 'right'
    this.ctx.textBaseline = 'top'
    this.ctx.fillStyle = '#d6dee8'
    this.ctx.fillText(String(this.playerState.inventory.rupees), 158, 4)
  }
}
