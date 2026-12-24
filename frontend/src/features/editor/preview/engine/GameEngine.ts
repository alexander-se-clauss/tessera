import type { GameMap, ItemRequirement, MapEvent, MapObject, ObjectType, PlayerConfig } from '../../model/types'
import { currentStateDef } from '../../model/objectSolidity'
import type { SpriteDefinition } from '../../sprites/types/sprite'
import { AnimatedTileTracker } from './AnimatedTileTracker'
import { PreviewMapLoader } from './PreviewMapLoader'
import { planBlockSlide } from './blockSlide'
import { Camera } from './Camera'
import { collectReward, findCollectible } from './collectibles'
import { CollisionMap } from './CollisionMap'
import { directionDelta } from './directionDelta'
import { hazardDamage, hurtPlayer } from './hazards'
import { HudRenderer } from './HudRenderer'
import { InputHandler } from './InputHandler'
import { interact } from './interactions'
import { isPresent, objectSpan } from './mapObjects'
import { MenuRenderer } from './MenuRenderer'
import { ObjectCollisionMap } from './ObjectCollisionMap'
import { ObjectTriggers } from './objectTriggers'
import { type Direction, PlayerEntity } from './PlayerEntity'
import { inventoryScopeId, tryUseInventoryItem } from './inventory'
import { PlayerState } from './PlayerState'
import { easeInOut, newMapOrigin } from './screenTransition'
import type { TriggerChain } from './stateRuns'
import { type CameraView, TileRenderer } from './TileRenderer'
import { type Contacts, updateContacts } from './touchContacts'
import type {
  GameEngineApi,
  GameEngineAssets,
  LoadedMap,
  ScreenTransition,
  ScreenTransitionDirection,
} from './types'

const VIEWPORT_W = 160
const VIEWPORT_H = 144
const HUD_H = 16
const GAME_VIEWPORT_H = VIEWPORT_H - HUD_H
const TRANSITION_DURATION_MS = 320

interface ActiveSlide {
  object: MapObject
  fromX: number
  fromY: number
  toX: number
  toY: number
  progress: number
  duration: number
}

interface SpawnAnimation {
  object: MapObject
  progress: number
  duration: number
}

export class GameEngine {
  private readonly ctx: CanvasRenderingContext2D
  private readonly animatedTileTracker: AnimatedTileTracker
  private readonly tileImages: GameEngineAssets['tileImages']
  private readonly tileHitboxes: GameEngineAssets['tileHitboxes']
  private readonly objectTypeMap: Map<string, ObjectType>
  private readonly spriteImage: HTMLCanvasElement | HTMLImageElement
  private readonly camera: Camera
  private readonly input: InputHandler
  private readonly playerState: PlayerState
  private readonly player: PlayerEntity
  private readonly renderer: TileRenderer
  private readonly hudRenderer: HudRenderer
  private readonly menuRenderer: MenuRenderer
  private readonly mapLoader: PreviewMapLoader
  private readonly onMapChange: GameEngineApi['onMapChange']

  private map: LoadedMap
  private events: MapEvent[]
  private collision: CollisionMap
  private objectCollision: ObjectCollisionMap
  private rafId = 0
  private lastTimestamp = 0
  private running = false
  private paused = false
  private menuOpen = false
  private activeTransition: ScreenTransition | null = null
  private pendingTransition = false
  private activeSlide: ActiveSlide | null = null
  private contacts: Contacts = new Map()
  private readonly spawnAnimations: SpawnAnimation[] = []
  private readonly triggers: ObjectTriggers
  private readonly respawnPoint: { x: number; y: number }

  constructor(
    canvas: HTMLCanvasElement,
    map: GameMap,
    events: MapEvent[],
    assets: GameEngineAssets,
    api: GameEngineApi,
    sprite: SpriteDefinition,
    spriteImage: HTMLCanvasElement | HTMLImageElement,
    spawnPoint: { x: number; y: number },
    playerConfig: PlayerConfig,
  ) {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Could not get 2D canvas context')
    this.mapLoader = new PreviewMapLoader(map, events, api.authToken)
    this.onMapChange = api.onMapChange
    this.ctx = ctx
    this.map = this.mapLoader.initialMap
    this.events = this.mapLoader.eventsFor(this.map.id)
    this.animatedTileTracker = new AnimatedTileTracker(assets.tilesets)
    this.tileImages = assets.tileImages
    this.tileHitboxes = assets.tileHitboxes
    this.objectTypeMap = new Map(assets.objectTypes.map((objectType) => [String(objectType.id), objectType]))
    this.triggers = new ObjectTriggers(this.objectTypeMap, {
      useItem: (requirement) => this.useItem(requirement),
      onObjectsChanged: () => this.rebuildObjectCollisionMap(),
      onAppear: (object) => this.startSpawnAnimation(object),
      send: (triggerId, chain) => this.fireTrigger(triggerId, chain),
    })
    this.spriteImage = spriteImage

    this.camera = new Camera(VIEWPORT_W, GAME_VIEWPORT_H)
    this.collision = new CollisionMap(this.map, this.tileHitboxes)
    this.objectCollision = this.buildObjectCollisionMap()
    this.input = new InputHandler()
    this.playerState = new PlayerState()
    this.renderer = new TileRenderer()
    this.hudRenderer = new HudRenderer(this.ctx, this.playerState, inventoryScopeId(this.map))
    this.menuRenderer = new MenuRenderer(this.ctx, this.playerState, inventoryScopeId(this.map))
    this.player = new PlayerEntity(spawnPoint.x, spawnPoint.y, map.tileWidth, map.tileHeight, playerConfig, sprite)
    this.respawnPoint = spawnPoint
  }

  start(): void {
    this.running = true
    this.paused = false
    // The first frame can be a paused one, which does not move the camera.
    this.updateCamera()
    this.lastTimestamp = performance.now()
    this.rafId = requestAnimationFrame((t) => this.loop(t))
  }

  pause(): void {
    this.paused = true
  }

  resume(): void {
    if (!this.running) return
    this.input.discardPressed()
    this.paused = false
    this.lastTimestamp = performance.now()
  }

  stop(): void {
    this.running = false
    cancelAnimationFrame(this.rafId)
    this.input.destroy()
    this.mapLoader.cancel()
  }

  private loop(timestamp: number): void {
    if (!this.running) return

    if (!this.paused) {
      const dt = Math.min((timestamp - this.lastTimestamp) / 1000, 0.1)
      this.lastTimestamp = timestamp
      this.update(dt)
    }

    this.render()
    this.rafId = requestAnimationFrame((t) => this.loop(t))
  }

  private update(dt: number): void {
    const menuWasOpen = this.menuOpen
    if (this.input.isMenuPressed()) {
      this.menuOpen = !this.menuOpen
    }
    if (menuWasOpen || this.menuOpen) this.input.discardPressed()

    if (this.activeTransition) {
      this.animatedTileTracker.update(dt * 1000)
      this.updateTransition(dt)
      return
    }

    if (this.menuOpen) {
      this.player.updateAnimation(dt, false)
      return
    }

    this.animatedTileTracker.update(dt * 1000)
    this.updateSpawnAnimations(dt)
    this.triggers.update(dt)

    if (this.activeSlide) {
      this.updateSlide(dt)
      this.player.updateAnimation(dt, false)
      this.updateCamera()
      return
    }

    if (!this.pendingTransition) {
      const blockedBy: MapObject[] = []
      this.player.update(dt, this.input, this.collision, this.objectCollision, (object, direction) => {
        blockedBy.push(object)
        return this.tryPushBlock(object, direction)
      })
      const crossing = this.detectCrossing()
      if (crossing) {
        this.handleCrossing(crossing)
      }
      this.checkCollectibleContact()
      this.checkTouchedObjects(blockedBy[0] ?? null)
      if (this.input.isActionJustPressed()) {
        this.handleInteraction()
      }
      this.checkHazardContact()
    } else {
      this.player.updateAnimation(dt, true)
    }

    this.updateCamera()
  }

  private updateCamera(): void {
    const mapPixelW = this.map.width * this.map.tileWidth
    const mapPixelH = this.map.height * this.map.tileHeight
    this.camera.follow(this.player.centerX, this.player.centerY, mapPixelW, mapPixelH)
  }

  private updateTransition(dt: number): void {
    const transition = this.activeTransition
    if (!transition) return

    transition.elapsed += dt * 1000
    transition.progress = Math.min(1, transition.elapsed / transition.duration)
    this.player.updateAnimation(dt, true)

    if (transition.progress < 1) return

    this.triggers.finish()
    this.triggers.reset(this.map.objects ?? [], 'on_room_exit')
    this.map = transition.toMap
    this.events = this.mapLoader.eventsFor(this.map.id)
    this.collision = new CollisionMap(this.map, this.tileHitboxes)
    this.rebuildObjectCollisionMap()
    this.hudRenderer.setActiveMapGroupId(inventoryScopeId(this.map))
    this.menuRenderer.setActiveMapGroupId(inventoryScopeId(this.map))
    this.player.setCollisionPosition(transition.playerEntryX, transition.playerEntryY)
    this.updateCamera()
    this.activeTransition = null
    this.pendingTransition = false
    this.onMapChange?.(this.map)
  }

  private render(): void {
    const ctx = this.ctx

    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, VIEWPORT_W, VIEWPORT_H)

    if (this.activeTransition) {
      this.renderTransition(this.activeTransition)
    } else {
      this.renderMap()
      if (this.menuOpen) {
        this.menuRenderer.render()
      }
    }

    this.hudRenderer.render()

    if (this.paused) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)'
      ctx.fillRect(0, 0, VIEWPORT_W, VIEWPORT_H)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 14px monospace'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('PAUSED', VIEWPORT_W / 2, VIEWPORT_H / 2)
    }
  }

  private renderMap(): void {
    this.ctx.save()
    this.ctx.translate(0, HUD_H)
    this.renderBelowPlayer(this.map, this.camera)
    this.player.draw(this.ctx, this.spriteImage, this.camera.x, this.camera.y)
    this.renderAbovePlayer(this.map, this.camera)
    this.ctx.restore()
  }

  /** Draws both maps like in normal play. The camera moves from its last view of the old map to its first view of the new one. */
  private renderTransition(transition: ScreenTransition): void {
    const { origin, cameraFrom, cameraTo } = transition
    const eased = easeInOut(transition.progress)
    const cameraX = cameraFrom.x + (cameraTo.x - cameraFrom.x) * eased
    const cameraY = cameraFrom.y + (cameraTo.y - cameraFrom.y) * eased
    const view = (x: number, y: number): CameraView => ({ x, y, viewportW: this.camera.viewportW, viewportH: this.camera.viewportH })
    const fromView = view(cameraX, cameraY)
    const toView = view(cameraX - origin.x, cameraY - origin.y)

    this.ctx.save()
    this.ctx.translate(0, HUD_H)
    this.renderBelowPlayer(transition.fromMap, fromView)
    this.renderBelowPlayer(transition.toMap, toView)
    const player = this.transitionPlayerPosition(transition)
    this.player.drawAt(this.ctx, this.spriteImage, Math.round(player.x - cameraX), Math.round(player.y - cameraY))
    this.renderAbovePlayer(transition.fromMap, fromView)
    this.renderAbovePlayer(transition.toMap, toView)
    this.ctx.restore()
  }

  private renderBelowPlayer(map: LoadedMap, camera: CameraView): void {
    this.renderLayer(map, 'background', camera)
    this.renderObjects(map, camera)
  }

  private renderAbovePlayer(map: LoadedMap, camera: CameraView): void {
    this.renderLayer(map, 'foreground', camera)
  }

  private renderLayer(map: LoadedMap, type: 'background' | 'foreground', camera: CameraView): void {
    const layer = map.layers.find((candidate) => candidate.type === type && candidate.visible)
    if (!layer) return
    this.renderer.drawLayer(this.ctx, layer, this.tileImages, map.tileWidth, map.tileHeight, camera, this.animatedTileTracker)
  }

  private renderObjects(map: LoadedMap, camera: CameraView): void {
    const ctx = this.ctx
    ctx.imageSmoothingEnabled = false

    const sortedObjects = [...(map.objects ?? [])].sort((a, b) => a.y - b.y || a.x - b.x)
    for (const object of sortedObjects) {
      if (!isPresent(object, this.objectTypeMap)) continue

      const objectType = this.objectTypeMap.get(String(object.objectTypeId))
      if (!objectType) continue

      const slide = this.activeSlide?.object.id === object.id ? this.activeSlide : null
      const spawn = this.spawnAnimations.find((animation) => animation.object.id === object.id)
      const easedSlide = slide ? easeInOut(slide.progress) : 0
      const renderTileX = slide ? slide.fromX + (slide.toX - slide.fromX) * easedSlide : object.x
      const renderTileY = slide ? slide.fromY + (slide.toY - slide.fromY) * easedSlide : object.y
      const spawnOffsetY = spawn ? spawnDropOffset(spawn.progress, map.tileHeight) : 0

      const baseTileIndex = this.objectBaseTileIndex(object, objectType)
      const tileIndex = this.animatedTileTracker.resolveTileIndex(objectType.tilesetId, baseTileIndex)
      const key = `${objectType.tilesetId}:${tileIndex}` as const
      const img = this.tileImages.get(key)
      if (!img) continue
      const sourceW = img instanceof HTMLImageElement ? img.naturalWidth : img.width
      const sourceH = img instanceof HTMLImageElement ? img.naturalHeight : img.height
      if (sourceW === 0 || sourceH === 0) continue

      const spanX = objectType.config.visual.spanX ?? objectType.spanX ?? 1
      const spanY = objectType.config.visual.spanY ?? objectType.spanY ?? 1
      const screenX = renderTileX * map.tileWidth - camera.x
      const screenY = renderTileY * map.tileHeight - camera.y + spawnOffsetY
      const width = map.tileWidth * spanX
      const height = map.tileHeight * spanY

      if (screenX + width < 0 || screenX > camera.viewportW) continue
      if (screenY + height < 0 || screenY > camera.viewportH) continue

      ctx.drawImage(img, 0, 0, sourceW, sourceH, Math.round(screenX), Math.round(screenY), width, height)
    }
  }

  private buildObjectCollisionMap(ignoreObjectIds = new Set<string>()): ObjectCollisionMap {
    const spawningIds = new Set(this.spawnAnimations.map((animation) => animation.object.id))
    return new ObjectCollisionMap(this.map.objects ?? [], this.objectTypeMap, new Set([...ignoreObjectIds, ...spawningIds]))
  }

  private rebuildObjectCollisionMap(): void {
    this.objectCollision = this.buildObjectCollisionMap()
  }

  private updateSlide(dt: number): void {
    const slide = this.activeSlide
    if (!slide) return

    slide.progress = Math.min(1, slide.progress + dt / slide.duration)
    if (slide.progress < 1) return

    slide.object.x = slide.toX
    slide.object.y = slide.toY
    if (slide.object.properties.movement?.pattern === 'push_once') {
      slide.object.properties = { ...slide.object.properties, movement: null }
    }
    this.activeSlide = null
    this.rebuildObjectCollisionMap()
    this.triggers.push(slide.object)
  }

  private updateSpawnAnimations(dt: number): void {
    if (this.spawnAnimations.length === 0) return

    for (let index = this.spawnAnimations.length - 1; index >= 0; index -= 1) {
      const animation = this.spawnAnimations[index]
      animation.progress = Math.min(1, animation.progress + dt / animation.duration)
      if (animation.progress >= 1) {
        this.spawnAnimations.splice(index, 1)
        this.rebuildObjectCollisionMap()
      }
    }
  }

  private tryPushBlock(blockedObj: MapObject, direction: Direction): boolean {
    if (this.activeSlide) return false

    const objectType = this.objectTypeMap.get(String(blockedObj.objectTypeId))
    if (!objectType) return false

    const slide = planBlockSlide(blockedObj, objectSpan(objectType), direction, {
      map: this.map,
      collision: this.collision,
      objectCollisionWithout: (objectId) => this.buildObjectCollisionMap(objectId ? new Set([objectId]) : undefined),
    })
    if (!slide) return false

    this.activeSlide = {
      object: blockedObj,
      fromX: blockedObj.x,
      fromY: blockedObj.y,
      toX: slide.toX,
      toY: slide.toY,
      progress: 0,
      duration: slide.duration,
    }
    this.rebuildObjectCollisionMap()
    return true
  }

  private checkHazardContact(): void {
    const damage = hazardDamage(this.map.objects ?? [], this.objectTypeMap, this.player)
    if (damage !== null && hurtPlayer(this.player, this.playerState, damage)) this.handleGameOver()
  }

  private checkCollectibleContact(): void {
    const target = findCollectible(this.map.objects ?? [], this.objectTypeMap, this.player.collisionBox, this.map)
    if (!target) return

    // The object disappears before the player stands on it.
    if (!this.contacts.has(target.id)) this.triggers.sendFromEmitter(target, 'on_touched')
    this.collectObject(target)
  }

  /** Every contact with an object counts as one touch, until it ends. */
  private checkTouchedObjects(blockedBy: MapObject | null): void {
    const { contacts, touched } = updateContacts({
      previous: this.contacts,
      objects: this.map.objects ?? [],
      objectTypes: this.objectTypeMap,
      tileSize: this.map,
      player: this.player,
      blockedBy,
    })
    this.contacts = contacts
    for (const object of touched) this.triggers.touch(object)
  }

  private handleInteraction(): void {
    const delta = directionDelta(this.player.direction)
    interact({
      objects: this.map.objects ?? [],
      objectTypes: this.objectTypeMap,
      events: this.events,
      cell: { x: this.player.tileX + delta.x, y: this.player.tileY + delta.y },
    }, {
      triggers: this.triggers,
      useItem: (requirement, amount) => this.useItem(requirement, amount),
      collect: (object) => this.collectObject(object),
      onObjectsChanged: () => this.rebuildObjectCollisionMap(),
      send: (triggerId) => this.fireTrigger(triggerId),
    })
  }

  private useItem({ item, itemId, consume }: ItemRequirement, amount = 1): boolean {
    return tryUseInventoryItem(this.playerState, inventoryScopeId(this.map), item, amount, consume, itemId)
  }

  private collectObject(target: MapObject): void {
    const reward = collectReward(target, this.playerState, inventoryScopeId(this.map))
    if (!reward) return

    this.triggers.cancel(target)
    this.mapLoader.markCollected(this.map.id, target.id)
    this.map.objects = (this.map.objects ?? []).filter((object) => object.id !== target.id)
    this.rebuildObjectCollisionMap()
    this.fireTrigger(reward.triggerId)
  }

  /** Every trigger goes through here, to the objects of the current map. */
  private fireTrigger(triggerId: string | null | undefined, chain?: TriggerChain): void {
    this.triggers.receive(triggerId, this.map.objects ?? [], chain)
  }

  private objectBaseTileIndex(object: MapObject, objectType: ObjectType): number {
    const stateDef = currentStateDef(object, objectType)
    if (stateDef) return stateDef.sprite.tileIndex

    const state = objectType.config.states?.find((candidate) => candidate.name === object.properties.currentState)
    return state?.tileIndex ?? objectType.config.visual.tileIndex
  }

  private startSpawnAnimation(object: MapObject): void {
    if (this.spawnAnimations.some((animation) => animation.object.id === object.id)) return
    this.spawnAnimations.push({ object, progress: 0, duration: 0.4 })
    this.rebuildObjectCollisionMap()
  }

  private handleGameOver(): void {
    const spawn = this.map.spawnPoint ?? this.respawnPoint
    this.player.placeOnTile(spawn.x, spawn.y, this.map.tileWidth, this.map.tileHeight)
    this.playerState.heal(this.playerState.health.maxHalfHearts)
    this.player.invincibleTimer = 0
    this.triggers.reset(this.mapLoader.loadedMaps().flatMap((map) => map.objects ?? []), 'on_respawn')
  }

  private detectCrossing(): ScreenTransitionDirection | null {
    const requestedDirection = this.requestedTransitionDirection()
    if (!requestedDirection) return null

    const mapPixelW = this.map.width * this.map.tileWidth
    const mapPixelH = this.map.height * this.map.tileHeight
    const crossEast = this.player.collisionX + this.player.collisionWidth >= mapPixelW
    const crossWest = this.player.collisionX <= 0
    const crossSouth = this.player.collisionY + this.player.collisionHeight >= mapPixelH
    const crossNorth = this.player.collisionY <= 0

    if (requestedDirection === 'east' && crossEast) return 'east'
    if (requestedDirection === 'west' && crossWest) return 'west'
    if (requestedDirection === 'south' && crossSouth) return 'south'
    if (requestedDirection === 'north' && crossNorth) return 'north'
    return null
  }

  private requestedTransitionDirection(): ScreenTransitionDirection | null {
    const left = this.input.isDown('a')
    const right = this.input.isDown('d')
    const up = this.input.isDown('w')
    const down = this.input.isDown('s')

    if (left || right) return right ? 'east' : 'west'
    if (up || down) return down ? 'south' : 'north'
    return null
  }

  private async handleCrossing(direction: ScreenTransitionDirection): Promise<void> {
    if (this.pendingTransition || this.activeTransition) return
    this.pendingTransition = true

    const mapPixelW = this.map.width * this.map.tileWidth
    const mapPixelH = this.map.height * this.map.tileHeight
    this.player.clampCollisionWithin(mapPixelW, mapPixelH)

    try {
      const neighborId = await this.mapLoader.resolveNeighborId(this.map, direction)
      if (!neighborId) {
        this.pendingTransition = false
        return
      }

      const neighborMap = await this.mapLoader.loadMap(neighborId)
      if (!neighborMap) {
        this.pendingTransition = false
        return
      }

      const entry = this.computeEntryPosition(direction, neighborMap)
      if (!this.canEnter(neighborMap, entry)) {
        this.pendingTransition = false
        return
      }

      this.beginTransition(direction, neighborMap, entry)
    } catch {
      this.pendingTransition = false
    }
  }

  /** Whether the player fits on the map at the position, without touching a solid tile or object. */
  private canEnter(map: LoadedMap, { x, y }: { x: number; y: number }): boolean {
    if (x < 0 || x + this.player.collisionWidth > map.width * map.tileWidth) return false
    if (y < 0 || y + this.player.collisionHeight > map.height * map.tileHeight) return false
    const collision = new CollisionMap(map, this.tileHitboxes)
    const objectCollision = new ObjectCollisionMap(map.objects ?? [], this.objectTypeMap)
    return !this.player.isBlockedAt(x, y, collision, objectCollision)
  }

  private beginTransition(direction: ScreenTransitionDirection, toMap: LoadedMap, entry: { x: number; y: number }): void {
    const fromMap = this.map
    const { viewportW, viewportH } = this.camera
    const origin = newMapOrigin(direction, fromMap, toMap, { w: viewportW, h: viewportH })
    const entryCamera = new Camera(viewportW, viewportH)
    entryCamera.follow(
      this.player.centerX - this.player.collisionX + entry.x,
      this.player.centerY - this.player.collisionY + entry.y,
      toMap.width * toMap.tileWidth,
      toMap.height * toMap.tileHeight,
    )
    this.activeTransition = {
      direction,
      fromMap,
      toMap,
      origin,
      cameraFrom: { x: this.camera.x, y: this.camera.y },
      cameraTo: { x: origin.x + entryCamera.x, y: origin.y + entryCamera.y },
      playerEntryX: entry.x,
      playerEntryY: entry.y,
      playerStartX: this.player.collisionX,
      playerStartY: this.player.collisionY,
      progress: 0,
      duration: TRANSITION_DURATION_MS,
      elapsed: 0,
    }
  }

  private computeEntryPosition(direction: ScreenTransitionDirection, toMap: LoadedMap): { x: number; y: number } {
    const mapPixelW = toMap.width * toMap.tileWidth
    const mapPixelH = toMap.height * toMap.tileHeight

    switch (direction) {
      case 'east':
        return { x: 0, y: this.player.collisionY }
      case 'west':
        return { x: mapPixelW - this.player.collisionWidth, y: this.player.collisionY }
      case 'south':
        return { x: this.player.collisionX, y: 0 }
      case 'north':
        return { x: this.player.collisionX, y: mapPixelH - this.player.collisionHeight }
    }
  }

  private transitionPlayerPosition(transition: ScreenTransition): { x: number; y: number } {
    const eased = easeInOut(transition.progress)
    const targetX = transition.playerEntryX + transition.origin.x
    const targetY = transition.playerEntryY + transition.origin.y

    return {
      x: transition.playerStartX + (targetX - transition.playerStartX) * eased - this.player.collisionOffsetX,
      y: transition.playerStartY + (targetY - transition.playerStartY) * eased - this.player.collisionOffsetY,
    }
  }
}

function spawnDropOffset(progress: number, tileHeight: number): number {
  const t = Math.max(0, Math.min(1, progress))
  return t < 0.7
    ? -(1 - t / 0.7) * tileHeight
    : Math.sin(((t - 0.7) / 0.3) * Math.PI) * tileHeight * 0.2
}
