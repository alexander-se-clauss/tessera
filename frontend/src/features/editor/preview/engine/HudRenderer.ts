import { drawHearts, HEART_SIZE, healthSummary, heartRows, heartsAreSummarized } from './hearts'
import { drawPixelArt, fill, type PixelArt } from './pixelArt'
import { drawText } from './pixelText'
import type { PlayerState } from './PlayerState'

/** Fixed places in the 160×16 px of the HUD. They never overlap, whatever the values are. */
export const HUD_REGIONS = {
  hearts: { x: 2, y: 1, width: 66, height: 14 },
  smallKeys: { x: 70, y: 4, width: 25, height: 8 },
  bossKey: { x: 100, y: 4, width: 9, height: 8 },
  rupees: { x: 130, y: 4, width: 28, height: 8 },
} as const

const KEY_ART: PixelArt = ['.oo..', 'o..o.', '.oooo']
const RUPEE_ART: PixelArt = ['..o..', '.ogo.', '..o..']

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
    fill(this.ctx, 'paper', 0, 0, 160, 16)
    this.renderHearts()
    this.renderKeys()
    this.renderRupees()
  }

  private renderHearts(): void {
    const { health } = this.playerState
    const { x, y: top, height } = HUD_REGIONS.hearts
    // A single row is on the same height as the counters.
    const y = heartRows(health) > 1 ? top : top + Math.floor((height - HEART_SIZE) / 2)
    drawHearts(this.ctx, health, { x, y, stepX: 8, stepY: HEART_SIZE })
    if (heartsAreSummarized(health)) drawText(this.ctx, healthSummary(health), x + 9, y + 1)
  }

  private renderKeys(): void {
    if (this.activeMapGroupId == null) return
    const count = this.playerState.inventory.smallKeys[this.activeMapGroupId] ?? 0
    if (count <= 0) return
    const { x, y } = HUD_REGIONS.smallKeys
    drawPixelArt(this.ctx, KEY_ART, x, y + 2)
    drawText(this.ctx, count > 99 ? '99+' : String(count), x + 9, y + 1)
  }

  private renderRupees(): void {
    const { x, y, width } = HUD_REGIONS.rupees
    drawPixelArt(this.ctx, RUPEE_ART, x, y + 2)
    drawText(this.ctx, String(this.playerState.inventory.rupees), x + width, y + 1, 'ink', 'right')
  }
}
