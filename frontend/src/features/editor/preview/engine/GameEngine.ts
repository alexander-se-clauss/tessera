import { eventsWithoutSpeaker, npcMessage } from '../../model/npcs'
import { findPlacementAt } from '../../model/placements'
import type { Dialog } from '../../model/dialog'
import { type DropChances, effectiveDrops, hasDrops, rollDrop } from '../../model/drops'
import { standingPosition } from '../../model/walkingArea'
import { returnWarpsOn, type WarpDestination } from '../../model/warp'
import type { EntryPoint, GameMap, ItemRequirement, MapGroup, MapEvent, MapObject, ObjectType, PlayerConfig } from '../../model/types'
import { currentStateDef } from '../../model/objectSolidity'
import { canShowHeldArt } from '../../model/actionDrawing'
import type { ProjectSounds, SoundChoice, SoundCue } from '../../model/soundCues'
import { type ActionActor, type Rect, resolveItemAction, type ResolvedAction, type ResolvedActionStep, type ResolvedItemAction } from '../../model/itemActions'
import type { SpriteDefinition } from '../../model/sprite'
import type { VisualEffect } from '../../model/visualEffects'
import { ActionRunner } from './ActionRunner'
import type { Point, ReachWorld } from './actionReach'
import { ContactCues } from './ContactCues'
import { ContactResponses } from './ContactResponses'
import { type ActionContact, type ActorContact, Strike } from './Strike'
import { AnimatedTileTracker } from './AnimatedTileTracker'
import { type MapPhaseChange, PreviewMapLoader } from './PreviewMapLoader'
import type { EnemyChanges } from './phaseChange'
import { planBlockSlide } from './blockSlide'
import { Camera } from './Camera'
import { collectReward, findCollectible } from './collectibles'
import { CollisionMap } from './CollisionMap'
import { CombatOverlay } from './CombatOverlay'
import { isComplete } from './completion'
import type { SlotIndex } from './controls'
import { DialogueBox } from './DialogueBox'
import { DialogueSession } from './DialogueSession'
import { tryExchange } from './dialogChecks'
import { directionDelta } from './directionDelta'
import { applyLoadout, slotAction } from './equipmentSlots'
import { hazardAt, hazardDamage, hurtPlayer } from './hazards'
import { Actor } from './Actor'
import { areOverlapping, areTouching, directionAway } from './boxes'
import { DefeatedEnemies } from './DefeatedEnemies'
import { EnemyEntity, type HitResult } from './EnemyEntity'
import { EventActivations } from './EventActivations'
import type { Random } from './enemyMovement'
import type { HudOptions } from '../../model/hudSettings'
import { drawHud, hudValues } from './hud'
import type { HudIconImages } from './hudIcons'
import { InputHandler } from './InputHandler'
import { interact } from './interactions'
import { ItemMenu } from './ItemMenu'
import { LootDrops, lootReward, placeForLoot } from './LootDrops'
import { canEnter, crossingDirection, entryPosition } from './mapCrossing'
import { isPresent, objectSpan, type TileSize, typeOfObject } from './mapObjects'
import { mapOverview, type MapPlace } from './mapOverview'
import { NpcFigure, npcFigures, type NpcSprites } from './NpcFigure'
import { drawPauseMenu } from './pauseMenuDrawing'
import { PauseMenu } from './PauseMenu'
import { ObjectCollisionMap } from './ObjectCollisionMap'
import { type ResetMoment, resetObjects } from './objectReset'
import { ObjectTriggers } from './objectTriggers'
import type { GameObservation, ObservedObject, Travel } from './observation'
import { type Direction, PlayerEntity } from './PlayerEntity'
import { giveItems, inventoryScopeId, type Received, tryUseInventoryItem } from './inventory'
import { ownTransitionSound, type StateChange, stateChangeCue } from './worldSounds'
import { handedOver, rewardSound, cueOfUse } from './itemSounds'
import { findSafePosition, safePosition } from './respawn'
import { PlayerState } from './PlayerState'
import { advanceTransition, easeInOut, startTransition, transitionCamera, transitionPlayerPosition } from './screenTransition'
import type { TriggerChain } from './stateRuns'
import { STANDARD_PHASE_ID } from '../../model/story'
import { StoryProgress } from './StoryProgress'
import { type CameraView, TileRenderer } from './TileRenderer'
import { VisualEffects } from './VisualEffects'
import { WaterCells } from './WaterCells'
import { type Contacts, updateContacts } from './touchContacts'
import type {
  GameEngineApi,
  GameEngineAssets,
  LoadedMap,
  RunOutcome,
  ScreenTransition,
  ScreenTransitionDirection,
} from './types'

const VIEWPORT_W = 160
const VIEWPORT_H = 144
const HUD_H = 16
const GAME_VIEWPORT_H = VIEWPORT_H - HUD_H

/** The checks on the way of a pushing player. At full speed, a block moves about a quarter of a cell in this time. */
const SLIDE_STEP_SECONDS = 0.02

interface ActiveSlide {
  object: MapObject
  direction: Direction
  /** The player moves with the block, until something interrupts it. */
  hasPlayer: boolean
  fromX: number
  fromY: number
  toX: number
  toY: number
  progress: number
  duration: number
}

/** An actor at a position in the pixels of the map, which can differ from its own one during a screen transition. */
type DrawnActor = { actor: Actor | NpcFigure; image: HTMLCanvasElement | HTMLImageElement; x: number; y: number }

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
  private readonly water: WaterCells
  private readonly objectTypeMap: Map<string, ObjectType>
  private readonly spriteImage: HTMLCanvasElement | HTMLImageElement
  private readonly camera: Camera
  private readonly input: InputHandler
  private readonly playerState: PlayerState
  private readonly player: PlayerEntity
  private readonly renderer: TileRenderer
  private readonly menu: PauseMenu
  private readonly equipment: NonNullable<GameEngineAssets['equipment']>
  /** Seconds per tile. */
  private readonly pushDuration: number
  private readonly dialogue: DialogueSession
  private readonly dialogueBox: DialogueBox
  private readonly mapLoader: PreviewMapLoader
  private readonly mapGroups: MapGroup[]
  private readonly hudIcons: HudIconImages
  private readonly hudOptions: HudOptions | undefined
  private readonly maps: MapPlace[]
  private readonly story: StoryProgress
  /** Set at the end of a run. Nothing in the game goes on after that. */
  private outcome: RunOutcome | null = null
  /** The player still shows its last animation, and the outcome is reported after it. */
  private isOutcomePending = false
  private readonly onOutcome: GameEngineApi['onOutcome']
  private readonly onMapChange: GameEngineApi['onMapChange']
  private readonly sounds: GameEngineApi['sounds']
  private readonly onEvent: GameEngineApi['onEvent']

  private readonly enemyKinds: NonNullable<GameEngineAssets['enemyKinds']>
  private readonly npcSprites: NpcSprites
  /** Only a new phase of the story changes them. */
  private readonly npcsByMap = new WeakMap<LoadedMap, NpcFigure[]>()
  private readonly random: Random

  private map: LoadedMap
  /** Also a defeated one, until it has disappeared. Change it with `setEnemies`. */
  private enemies: EnemyEntity[] = []
  /** Those that fight with the player, from the first to the last one. */
  private fighting: EnemyEntity[] = []
  /** The enemies of the next map during a screen transition. */
  private nextEnemies: EnemyEntity[] = []
  /** Those that a new phase of the story has placed where the player is. They appear when the player is gone. */
  private waitingEnemies: EnemyEntity[] = []
  /** NPCs that a new phase has placed where somebody is. They block when everybody is gone, so that nobody is stuck. */
  private readonly passableNpcIds = new Set<string>()
  private readonly defeatedEnemies = new DefeatedEnemies()
  /** Of the current map, with the return routes of bidirectional warps. */
  private events: MapEvent[]
  /** The events of all maps, for the return routes. */
  private readonly projectEvents: MapEvent[]
  private collision: CollisionMap
  private objectCollision: ObjectCollisionMap
  private rafId = 0
  private lastTimestamp = 0
  private running = false
  private paused = false
  private activeTransition: ScreenTransition | null = null
  private loadingWarp = false
  private warpFade: { elapsed: number; arrive?: () => void } | null = null
  private pendingTransition = false
  /** Changes when a crossing is cancelled, so that its answers are ignored. */
  private crossingId = 0
  private activeSlide: ActiveSlide | null = null
  private contacts: Contacts = new Map()
  private readonly spawnAnimations: SpawnAnimation[] = []
  private readonly triggers: ObjectTriggers
  private checkpoint: { map: LoadedMap; position: Point } | null = null
  private checkpointNotice = 0
  /** The IDs of all checkpoint events that were activated in this run, on any map. */
  private readonly reachedCheckpoints = new Set<number>()
  private readonly eventActivations = new EventActivations({
    useItem: (requirement, amount) => {
      const isUsed = this.useItem(requirement, amount)
      if (!isUsed) this.soundWorld('locked')
      else this.soundItemUse(requirement)
      return isUsed
    },
    send: (triggerId, chain) => this.fireTrigger(triggerId, chain),
    say: (content) => this.say(content),
    warp: target => this.warp(target),
    playSound: (action) => this.sounds?.run(action),
    advanceStory: (fromPhase) => this.advanceStory(fromPhase === STANDARD_PHASE_ID ? null : fromPhase),
    isBusy: () => this.dialogue.isOpen || this.activeSlide !== null,
    victory: message => this.finishRun({ kind: 'victory', message }),
    checkpoint: ({ id, x, y }) => {
      const map = this.map
      this.reachedCheckpoints.add(id)
      this.checkpoint = { map, position: this.positionOn({ x, y }, map) }
      this.checkpointNotice = 1.5
      this.soundWorld('checkpoint')
    },
  })
  /** Where the player came to the current map, in pixels. Used to respawn if the map has no spawn point. */
  private entrance: { x: number; y: number }
  /** The last position outside of water since the player came to its place. A drowned player returns there. */
  private shore: Point | null = null
  /** There is nowhere to return to. The player does not drown again until it has left the water. */
  private isStranded = false
  private readonly playerCanSwim: boolean
  /** With the item that was used, so that the action can end with it. */
  private readonly actions = new ActionRunner<ResolvedItemAction & { itemId: string }>()
  /** What the running action has reached so far. */
  private strike = new Strike<EnemyEntity>()
  private strikeHadEffect = false
  /** Own sounds of the running action. */
  private strikeSounds: ProjectSounds = {}
  /** Whether a wall or an immune enemy already had a sound in this action. */
  private hasStrikeSounded = false
  private strikeHitTerrain = false
  /** What the world, the menu and the dialogs have already played in this tick. */
  private readonly worldSounds = new Set<string>()
  /** Whether a reward or a used item had a sound in this tick. */
  private hasItemSounded = false
  /** Distance since the last footstep, in tiles. */
  private walked = 0
  /** Where the player keeps walking against something solid. */
  private bumpedTo: Direction | null = null
  /** The state changes on a map end at once when the player leaves it, and nobody is there to hear them. */
  private isLeavingMap = false
  private readonly responses: ContactResponses
  private readonly cues = new ContactCues()
  private readonly effects: VisualEffects
  private readonly loot = new LootDrops()
  private readonly overlay = new CombatOverlay()
  private readonly actor: ActionActor
  private readonly heldImages: NonNullable<GameEngineAssets['heldImages']>

  constructor(
    canvas: HTMLCanvasElement,
    map: GameMap,
    events: MapEvent[],
    assets: GameEngineAssets,
    api: GameEngineApi,
    sprite: SpriteDefinition,
    spriteImage: HTMLCanvasElement | HTMLImageElement,
    spawnPoint: Omit<EntryPoint, 'mapId'>,
    playerConfig: PlayerConfig,
    dialogueText?: CanvasRenderingContext2D | null,
  ) {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Could not get 2D canvas context')
    this.mapLoader = new PreviewMapLoader(map, events, api.authToken, assets.storyPhases)
    this.onOutcome = api.onOutcome
    this.onMapChange = api.onMapChange
    this.sounds = api.sounds
    this.onEvent = api.onEvent
    this.ctx = ctx
    this.map = this.mapLoader.initialMap
    this.projectEvents = assets.projectEvents ?? events
    this.events = this.eventsOn(this.map.id)
    this.animatedTileTracker = new AnimatedTileTracker(assets.tilesets)
    this.tileImages = assets.tileImages
    this.tileHitboxes = assets.tileHitboxes
    this.water = new WaterCells(assets.waterTiles)
    this.playerCanSwim = playerConfig.canSwim ?? false
    this.objectTypeMap = new Map(assets.objectTypes.map((objectType) => [String(objectType.id), objectType]))
    this.responses = new ContactResponses(this.objectTypeMap, {
      switchState: (object, stateId, cause) => this.triggers.switchState(object, stateId, cause),
      remove: (object) => {
        this.soundWorld('break')
        this.removeObject(object)
      },
      boundsOf: (object) => this.objectBounds(object),
      onDestroyed: (object, bounds) => {
        const { drops, contactReactions } = typeOfObject(object, this.objectTypeMap)?.config ?? {}
        this.dropLoot(bounds, effectiveDrops(drops, object.properties.drops))
        if (contactReactions?.destructionEffect) this.effects.playOn(contactReactions.destructionEffect, bounds)
        api.onObjectDestroyed?.({ mapId: this.map.id, object, position: { x: bounds.x, y: bounds.y } })
      },
    })
    this.triggers = new ObjectTriggers(this.objectTypeMap, {
      useItem: (requirement) => this.useItem(requirement),
      onChange: (change) => this.soundStateChange(change),
      onLocked: () => this.soundWorld('locked'),
      onObjectsChanged: () => this.rebuildObjectCollisionMap(),
      onAppear: (object) => this.startSpawnAnimation(object),
      send: (triggerId, chain) => this.fireTrigger(triggerId, chain),
    })
    this.spriteImage = spriteImage

    this.heldImages = assets.heldImages ?? new Map()
    this.actor = {
      baseFrame: { width: sprite.baseFrameWidth, height: sprite.baseFrameHeight },
      actions: sprite.actions,
      bindings: playerConfig.loadout?.actionBindings ?? [],
    }

    this.enemyKinds = assets.enemyKinds ?? new Map()
    this.npcSprites = assets.npcSprites ?? new Map()
    this.effects = new VisualEffects(assets.effectSprites)
    this.random = assets.random ?? Math.random

    this.camera = new Camera(VIEWPORT_W, GAME_VIEWPORT_H)
    this.collision = new CollisionMap(this.map, this.tileHitboxes)
    this.objectCollision = this.buildObjectCollisionMap()
    this.input = new InputHandler()
    this.playerState = new PlayerState()
    this.equipment = assets.equipment ?? { items: [], actionSets: [] }
    this.pushDuration = playerConfig.pushDuration
    applyLoadout(this.playerState.inventory, this.equipment, playerConfig.loadout)
    this.menu = new PauseMenu(new ItemMenu(this.playerState, this.equipment.items, assets.itemIcons), (sound) => this.soundWorld(sound))
    this.renderer = new TileRenderer()
    this.dialogueBox = new DialogueBox(this.ctx, dialogueText)
    this.dialogue = new DialogueSession(this.dialogueBox, {
      attempt: (exchange) => {
        const { items } = this.equipment
        const received = tryExchange(exchange, { state: this.playerState, scopeId: inventoryScopeId(this.map), items, reachedCheckpoints: this.reachedCheckpoints })
        if (!received) return false
        const given = handedOver(exchange)
        // In a trade, only the reward can be heard.
        if (received.length > 0) this.soundReward(received)
        else if (given) this.soundItemUse({ item: given.itemType, itemId: given.itemId })
        return true
      },
      give: (rewards) => this.soundReward(giveItems(this.playerState, inventoryScopeId(this.map), rewards, this.equipment.items)),
      // The phase stays the same during a dialog. So it goes on at most once, whatever the answers were.
      onEnd: (storySources) => { if (storySources.has(this.storyPhaseId ?? STANDARD_PHASE_ID)) this.advanceStory(this.storyPhaseId) },
      // The sound of a reward or of a used item says more.
      onSound: (sound) => { if (!this.hasItemSounded) this.soundWorld(sound) },
    })
    this.mapGroups = assets.mapGroups ?? []
    this.maps = assets.maps ?? []
    this.story = new StoryProgress(assets.storyPhases ?? [])
    this.hudIcons = assets.hudIcons ?? {}
    this.hudOptions = assets.hudOptions
    this.player = new PlayerEntity(map.tileWidth, map.tileHeight, playerConfig, sprite, this.heldImages)
    if (spawnPoint.facing) this.player.direction = spawnPoint.facing
    this.entrance = this.positionOn(spawnPoint, map)
    this.setEnemies(this.createEnemies(this.map))
    this.placeAwayFromDanger(this.entrance)
    this.holdReturn()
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

  /** The current phase of the story on all maps, or null for the built-in one. */
  get storyPhaseId(): string | null {
    return this.story.phaseId
  }

  /**
   * The only way to the next phase of the story, for everything that can cause it. Does nothing unless the story is in
   * the expected phase, see `StoryProgress`. Returns whether it went on. The maps follow at the end of the tick.
   */
  advanceStory(expectedPhaseId: string | null | undefined): boolean {
    return !this.outcome && this.story.advanceFrom(expectedPhaseId)
  }

  /** Shows what items reach. The game itself stays the same. */
  showContacts(isOn: boolean): void {
    this.overlay.show(isOn)
  }

  /** Shows a visual effect once on the current map. `origin` is a place in the pixels of the map. The game itself stays the same. */
  playEffect(effect: VisualEffect, origin: Point): void {
    this.effects.play(effect, origin)
  }

  stop(): void {
    this.running = false
    this.effects.clear()
    cancelAnimationFrame(this.rafId)
    this.cancelAction()
    this.input.destroy()
    this.cancelCrossing()
    this.mapLoader.cancel()
  }

  private loop(timestamp: number): void {
    if (!this.running) return

    if (!this.paused) {
      const seconds = (timestamp - this.lastTimestamp) / 1000
      this.lastTimestamp = timestamp
      this.step(seconds)
    }

    this.render()
    this.rafId = requestAnimationFrame((t) => this.loop(t))
  }

  /**
   * Advances the game by one frame, as the loop does with the time since the last one. Without `start`, nothing else
   * advances it, so the same steps and keys always lead to the same game. Does nothing while the game is paused.
   */
  step(seconds: number): void {
    if (!this.paused) this.update(Math.min(seconds, 0.1))
  }

  /** What can be seen of the game right now. The result is a copy. */
  observe(): GameObservation {
    const { x, y } = this.player.walkingArea
    const { inventory, health } = this.playerState
    const cells = Array.from({ length: this.map.width * this.map.height }, (_, index) => ({ x: index % this.map.width, y: Math.floor(index / this.map.width) }))
    return {
      mapId: this.map.id,
      travel: this.travel,
      outcome: this.outcome?.kind ?? null,
      player: { x, y, cell: { x: this.player.tileX, y: this.player.tileY }, direction: this.player.direction, halfHearts: health.currentHalfHearts, rupees: inventory.rupees },
      objectsByMap: Object.fromEntries(this.mapLoader.loadedMaps().map((map) => [map.id, (map.objects ?? []).map((object) => this.observeObject(object))])),
      solidCells: cells.filter((cell) => this.objectCollision.isSolid(cell.x, cell.y)).map((cell) => `${cell.x},${cell.y}`),
    }
  }

  private observeObject(object: MapObject): ObservedObject {
    const objectType = typeOfObject(object, this.objectTypeMap)
    return {
      id: object.id,
      x: object.x,
      y: object.y,
      stateId: currentStateDef(object, objectType)?.id ?? null,
      isPresent: isPresent(object, this.objectTypeMap),
      canBePushed: Boolean(object.properties.movement),
    }
  }

  private get travel(): Travel | null {
    if (this.loadingWarp || this.warpFade) return 'warping'
    if (this.activeTransition) return 'sliding'
    return this.pendingTransition ? 'loading' : null
  }

  private update(dt: number): void {
    this.tick(dt)
    this.followStory()
  }

  private tick(dt: number): void {
    this.worldSounds.clear()
    this.hasItemSounded = false
    if (this.outcome) {
      if (this.isOutcomePending && this.player.updatePlayOnce(dt)) {
        this.sounds?.play('gameOver')
        this.reportOutcome(this.outcome)
      }
      return
    }
    if (this.loadingWarp || this.warpFade) {
      this.input.discardPressed()
      const fade = this.warpFade
      if (!fade) return
      fade.elapsed += dt
      if (fade.elapsed >= 0.2 && fade.arrive) {
        fade.arrive()
        fade.arrive = undefined
      }
      if (fade.elapsed >= 0.4) this.warpFade = null
      return
    }
    if (this.dialogue.isOpen) {
      // A key that has selected an answer must not move the player afterwards.
      this.input.release(this.dialogue.press(this.input.takePressed()))
      this.player.updateAnimation(dt, false)
      this.updateEnemies(dt, false)
      return
    }

    if (this.player.isDrowning) this.input.discardPressed()
    // The menu gets all presses, also the ones in the moment when it opens or closes. None of them reaches the game.
    if (this.menu.isOpen || this.input.isMenuPressed()) this.menu.press(this.input.takePressed())
    if (this.menu.isOpen) {
      if (!this.activeTransition) {
        this.player.updateAnimation(dt, false)
        this.updateEnemies(dt, false)
      }
      return
    }
    // Taken in every frame, so that a press while the player cannot act is not executed later.
    const slotPress = this.input.takeSlotPress()

    if (this.activeTransition) {
      this.animatedTileTracker.update(dt * 1000)
      this.updateTransition(dt)
      return
    }

    this.animatedTileTracker.update(dt * 1000)
    this.updateSpawnAnimations(dt)
    this.checkpointNotice = Math.max(0, this.checkpointNotice - dt)
    this.cues.update(dt)
    this.effects.update(dt)
    this.overlay.update(dt)
    this.triggers.update(dt)
    // A trigger can end play, start a warp or show a message. Nothing else may happen to the player then.
    if (this.isInterrupted) return

    // At a border without a neighbor, every tick starts a crossing that ends at once. That must not stop the enemies.
    const isLoadingMap = this.pendingTransition

    if (this.player.isDrowning) {
      this.updateDrowning(dt)
      return
    }

    if (this.activeSlide) {
      const { hasPlayer } = this.activeSlide
      this.updateSlide(dt)
      if (this.isInterrupted) return
      this.updateShift(dt)
      this.checkWater()
      this.player.updateAnimation(dt, hasPlayer, hasPlayer)
      this.updateEnemies(dt, !isLoadingMap)
      this.updateCamera()
      return
    }

    if (this.player.isShifted) {
      this.input.discardPressed()
      this.player.hold(dt)
      this.updateShift(dt)
      this.player.updateAnimation(dt, false)
      this.checkCollectibleContact()
      this.checkWater()
      this.checkContacts(null)
      this.checkHazardContact()
    } else if (this.actions.isRunning) {
      this.updateAction(dt)
    } else if (!this.pendingTransition) {
      const blockedBy: MapObject[] = []
      const start = this.player.walkingArea
      this.player.update(dt, this.input, this.collision, this.objectCollision, (object, direction) => {
        blockedBy.push(object)
        return this.tryPushBlock(object, direction)
      })
      this.soundFootsteps(start)
      const crossing = crossingDirection(this.input, this.player.walkingArea, this.map)
      if (crossing) {
        this.handleCrossing(crossing)
      }
      this.checkCollectibleContact()
      if (this.checkWater()) {
        this.updateEnemies(dt, true)
        this.updateCamera()
        return
      }
      this.checkContacts(blockedBy[0] ?? null)
      this.soundBump()
      if (this.isInterrupted) return
      if (this.input.isActionJustPressed()) {
        this.handleInteraction()
        if (this.isInterrupted) return
      } else if (slotPress !== null && !this.pendingTransition && !this.activeTransition && !this.activeSlide) {
        this.useSlot(slotPress)
      }
      this.checkHazardContact()
    } else {
      this.player.updateAnimation(dt, true)
    }
    if (this.isInterrupted) return
    this.updateEnemies(dt, !isLoadingMap)

    this.updateCamera()
  }

  /** Whether a run has ended or a warp or a text has started in the current tick, so that the rest of it must not go on. */
  private get isInterrupted(): boolean {
    return !!this.outcome || this.loadingWarp || this.dialogue.isOpen
  }

  private say(content: string | Dialog): void {
    this.dialogue.open(content)
    if (!this.dialogue.isOpen) return
    // A press of the same tick would skip the first page.
    this.input.discardPressed()
    // The tick ends here, but the player has already moved.
    this.updateCamera()
  }

  private createEnemies(map: LoadedMap): EnemyEntity[] {
    return (map.enemies ?? []).flatMap((enemy) => {
      const kind = this.enemyKinds.get(enemy.enemyTypeId)
      return kind && !this.defeatedEnemies.has(map.id, enemy.id) ? [new EnemyEntity(enemy, kind, map, this.random, this.heldImages)] : []
    })
  }

  private npcsOn(map: LoadedMap): NpcFigure[] {
    const npcs = this.npcsByMap.get(map) ?? npcFigures(map, this.npcSprites)
    this.npcsByMap.set(map, npcs)
    return npcs
  }

  /** The player and the enemies block each other. The enemies do not block one another. */
  private setEnemies(enemies: EnemyEntity[]): void {
    this.enemies = enemies
    this.player.blockers = this.livingEnemies
    for (const enemy of enemies) enemy.blockers = [this.player]
  }

  private get livingEnemies(): EnemyEntity[] {
    return this.enemies.filter(({ isDefeated }) => !isDefeated)
  }

  private updateEnemies(dt: number, canMove: boolean): void {
    if (this.outcome || this.enemies.length === 0) return
    if (!canMove) {
      for (const enemy of this.enemies) enemy.updateAnimation(dt, false)
      this.reportFights()
      return
    }
    // The player has moved. The enemies could already be gone again after their own movement.
    this.checkEnemyTouch()
    if (this.outcome) return
    const obstacles = { collision: this.collision, objects: this.currentObjectCollision }
    for (const enemy of this.enemies) {
      enemy.update(dt, obstacles, this.player, (step, action, strike) => this.strikePlayer(enemy, step, action, strike),
        () => this.sounds?.play('enemyAttack', enemy.kind.sounds))
      if (this.outcome) return
    }
    if (this.enemies.some(({ isGone }) => isGone)) this.setEnemies(this.enemies.filter(({ isGone }) => !isGone))
    this.checkEnemyTouch()
    for (const enemy of this.enemies) enemy.endContact()
    this.reportFights()
  }

  private reportFights(): void {
    const others = this.enemies.filter((enemy) => !this.fighting.includes(enemy))
    const fighting = [...this.fighting, ...others].filter(({ isFighting }) => isFighting)
    if (fighting.length === this.fighting.length && fighting.every((enemy, index) => enemy === this.fighting[index])) return
    this.fighting = fighting
    this.sounds?.changeFights(fighting.map(({ fight }) => fight))
  }

  private checkEnemyTouch(): void {
    if (!this.isVulnerable) return
    const enemy = this.enemies.find((candidate) => candidate.kind.touchDamage > 0 && candidate.isTouching(this.player))
    if (!enemy) return
    enemy.continueFight()
    this.hurt(enemy.kind.touchDamage, directionAway(this.player.collisionBox, enemy.collisionBox))
  }

  /** One step of an attack. An invincible player uses up the strike without damage. */
  private strikePlayer(enemy: EnemyEntity, step: ResolvedActionStep, action: ResolvedAction, strike: Strike<Actor>): void {
    const source = { id: enemy.id, box: enemy.collisionBox, ground: enemy.walkingArea, origin: { x: enemy.pixelX, y: enemy.pixelY } }
    const [contact] = strike.activate(step, action, source, { ...this.reachWorld, actors: [this.player] }).actors
    this.overlay.addReach(enemy, strike)
    if (!contact) return
    const { damage, facing, point } = contact
    const hurts = damage > 0 && this.isVulnerable
    this.overlay.addOutcome(enemy, hurts ? 'hit' : 'blocked', point)
    if (!hurts) return
    enemy.continueFight()
    this.hurt(damage, facing)
  }

  /** The solid objects, with the way of a block that slides. */
  private get currentObjectCollision(): ObjectCollisionMap {
    return this.activeSlide ? this.collisionWithSlide(this.activeSlide) : this.objectCollision
  }

  private updateShift(dt: number): void {
    if (!this.player.isShifted) return
    const size = { width: this.map.width * this.map.tileWidth, height: this.map.height * this.map.tileHeight }
    this.player.updateShift(dt, size, this.collision, this.currentObjectCollision)
  }

  private get isVulnerable(): boolean {
    return this.player.invincibleTimer <= 0 && !this.player.isDrowning
  }

  /** The reaction to all damage. Enemies also shift the player into a direction. */
  private hurt(damage: number, shift?: Direction): void {
    if (this.player.isDrowning) return
    this.cancelAction()
    if (hurtPlayer(this.player, this.playerState, damage)) {
      this.handleGameOver()
      return
    }
    if (damage > 0) {
      this.cues.flashActor(this.player)
      this.sounds?.play('playerHurt')
    }
    if (!shift) return
    this.player.startShift(shift)
    this.cancelCrossing()
    if (this.activeSlide) this.activeSlide.hasPlayer = false
  }

  /** The whole way of the block is solid, so that nobody meets it in the same cell. */
  private collisionWithSlide({ object, fromX, fromY, toX, toY }: ActiveSlide): ObjectCollisionMap {
    const cells = Math.max(Math.abs(toX - fromX), Math.abs(toY - fromY))
    const way = Array.from({ length: cells }, (_, index) => {
      const part = (index + 1) / cells
      return { ...object, x: fromX + (toX - fromX) * part, y: fromY + (toY - fromY) * part }
    })
    return new ObjectCollisionMap([...(this.map.objects ?? []), ...way], this.objectTypeMap, new Set(this.spawnAnimations.map((animation) => animation.object.id)))
  }

  private get reachWorld(): ReachWorld<EnemyEntity> {
    return { map: this.map, objectTypes: this.objectTypeMap, collision: this.collision, actors: this.livingEnemies }
  }

  /** Both buttons go through here. The slot is read again for every press. */
  private useSlot(slot: SlotIndex): void {
    const used = slotAction(this.playerState.inventory, this.equipment, slot)
    if (!used) return
    const resolved = resolveItemAction(used.actionSet, this.actor, this.player.direction)
    if (!resolved.ok) return
    if (!canShowHeldArt(resolved.action.steps, { sprite: this.spriteImage, held: this.heldImages }, this.actor.baseFrame)) return
    if (!this.actions.start({ ...resolved.action, itemId: used.item.id })) return
    this.sounds?.play('swing', used.actionSet.sounds)
    this.strikeSounds = used.actionSet.sounds ?? {}
    this.hasStrikeSounded = false
    this.strike = new Strike<EnemyEntity>()
    this.strikeHadEffect = false
    this.strikeHitTerrain = false
    this.overlay.forget(this.player)
    this.player.actionStep = this.actions.step
  }

  /** The player stays in place and keeps the direction until the last step is over. The world goes on. */
  private updateAction(dt: number): void {
    // Not later, when the player can use it again.
    this.input.discardPressed()
    this.player.hold(dt)
    if (!this.playerState.inventory.ownedItems.has(this.actions.action!.itemId)) this.actions.cancel()
    this.actions.update(dt, (step, action) => this.activateStep(step, action))
    if (this.outcome) return
    this.player.actionStep = this.actions.step
    this.checkCollectibleContact()
    this.checkWater()
    this.checkContacts(null)
    this.checkHazardContact()
  }

  /** Each type of behavior has its own effect here. */
  private activateStep(step: ResolvedActionStep, action: ResolvedItemAction): void {
    if (this.outcome) return
    switch (action.behavior.type) {
      case 'directional_contact': {
        const source = { id: null, box: this.player.collisionBox, ground: this.player.walkingArea, origin: { x: this.player.pixelX, y: this.player.pixelY } }
        const { objects, actors } = this.strike.activate(step, action, source, this.reachWorld)
        this.overlay.addReach(this.player, this.strike)
        let isStopped = false
        let isBlocked = false
        for (const contact of objects) {
          if (this.respondToContact(contact) === 'blocked') isStopped = true
          if (this.outcome) return
        }
        for (const contact of actors) {
          if (this.hitEnemy(contact) === 'none') isBlocked = true
          if (this.outcome) return
        }
        this.showBlockingTerrain()
        if (isBlocked) this.soundBlockedStrike('block')
        else if (isStopped || this.strikeHitTerrain) this.soundBlockedStrike('wallStrike')
      }
    }
  }

  private respondToContact(contact: ActionContact): 'hit' | 'blocked' | 'none' {
    const result = this.responses.respond(contact)
    if (result === 'damaged') this.cues.flash(contact.target)
    if (result !== 'none') {
      this.strikeHadEffect = true
      this.showOutcome('hit', contact.point)
      return 'hit'
    }
    if (!contact.isSolid) return 'none'
    this.showOutcome('blocked', contact.point)
    return 'blocked'
  }

  /** At most once per action, and not when it also had an effect. */
  private soundBlockedStrike(cue: 'wallStrike' | 'block'): void {
    if (this.strikeHadEffect || this.hasStrikeSounded) return
    this.hasStrikeSounded = true
    this.sounds?.play(cue, this.strikeSounds)
  }

  private hitEnemy(contact: ActorContact<EnemyEntity>): HitResult {
    const { target, point } = contact
    const result = target.takeHit(contact)
    if (result === 'none') {
      this.showOutcome('blocked', point)
      return result
    }
    this.strikeHadEffect = true
    this.showOutcome('hit', point)
    this.sounds?.play(result === 'damaged' ? 'enemyHurt' : 'enemyDefeat', target.kind.sounds)
    if (result === 'damaged') {
      this.cues.flashActor(target)
      target.startShift(directionAway(target.collisionBox, this.player.collisionBox))
    } else {
      this.defeatedEnemies.add(this.map.id, target.id, target.returns)
      this.dropLoot(target.collisionBox, effectiveDrops(target.kind.drops, target.drops))
      this.player.blockers = this.livingEnemies
      if (target.triggerId && this.isGroupDefeated(target.triggerId)) this.fireTrigger(target.triggerId)
      if (!this.outcome && this.isGroupDefeated()) this.eventActivations.allDefeated(this.events)
    }
    return result
  }

  /** All cells of the object, in the pixels of the map. */
  private objectBounds(object: MapObject): Rect {
    const { tileWidth, tileHeight } = this.map
    const objectType = typeOfObject(object, this.objectTypeMap)
    const span = objectType ? objectSpan(objectType) : { x: 1, y: 1 }
    return { x: object.x * tileWidth, y: object.y * tileHeight, width: span.x * tileWidth, height: span.y * tileHeight }
  }

  /** Rolls once for something that was just destroyed or defeated. What is left of it already counts as an obstacle. */
  private dropLoot(source: Rect, chances: DropChances): void {
    const drop = hasDrops(chances) ? rollDrop(chances, this.random) : null
    if (!drop) return
    this.loot.add(drop, placeForLoot(source, { player: this.player.collisionBox, tileSize: this.map, isFree: (point) => this.isFreeForLoot(point) }))
  }

  private isFreeForLoot({ x, y }: Point): boolean {
    const { tileWidth, tileHeight } = this.map
    const cell = { x: Math.floor(x / tileWidth), y: Math.floor(y / tileHeight) }
    if (this.collision.isOutOfBounds(cell.x, cell.y) || this.objectCollision.isSolid(cell.x, cell.y)) return false
    if (!this.canSwim && this.water.has(this.map, cell)) return false
    const hitbox = this.collision.getHitbox(cell.x, cell.y)
    if (!hitbox) return true
    const [left, top] = [cell.x * tileWidth + hitbox.offsetX, cell.y * tileHeight + hitbox.offsetY]
    return x < left || x >= left + hitbox.width || y < top || y >= top + hitbox.height
  }

  /**
   * Placed enemies with the same ID are a group that sends it together. Without an ID, it is about all enemies of the map.
   * Who comes back must be defeated again.
   */
  private isGroupDefeated(triggerId?: string): boolean {
    const group = (this.map.enemies ?? []).filter((enemy) => (triggerId === undefined || enemy.triggerId === triggerId) && this.enemyKinds.has(enemy.enemyTypeId))
    return isComplete(group, ({ id }) => this.defeatedEnemies.has(this.map.id, id))
  }

  private showOutcome(kind: 'hit' | 'blocked', point: Point): void {
    this.cues.add(kind, point)
    this.overlay.addOutcome(this.player, kind, point)
  }

  /** Once per strike, and not when it also had an effect, for example on a switch in a wall. */
  private showBlockingTerrain(): void {
    const point = this.strike.reach?.terrain
    if (!point || this.strikeHadEffect || this.strikeHitTerrain) return
    this.strikeHitTerrain = true
    this.showOutcome('blocked', point)
  }

  /** Ends the pose, the lock of the movement and all further hits. What already happened stays. */
  private cancelAction(): void {
    this.actions.cancel()
    this.player.actionStep = null
  }

  private updateCamera(): void {
    const mapPixelW = this.map.width * this.map.tileWidth
    const mapPixelH = this.map.height * this.map.tileHeight
    this.camera.follow(this.player.centerX, this.player.centerY, mapPixelW, mapPixelH)
  }

  private updateTransition(dt: number): void {
    const transition = this.activeTransition
    if (!transition) return

    const isComplete = advanceTransition(transition, dt)
    this.player.updateAnimation(dt, true)

    if (!isComplete) return

    this.enterMap(transition.toMap, { x: transition.playerEntryX, y: transition.playerEntryY }, this.nextEnemies)
    this.nextEnemies = []
    this.activeTransition = null
    this.pendingTransition = false
  }

  private enterMap(map: LoadedMap, entry: Point, enemies: EnemyEntity[]): void {
    this.isLeavingMap = true
    this.triggers.finish()
    this.isLeavingMap = false
    if (this.outcome) return
    this.resetMaps([this.map], 'on_room_exit')
    const leftScope = inventoryScopeId(this.map)
    if (inventoryScopeId(map) !== leftScope) {
      this.resetMaps(this.mapLoader.loadedMaps().filter((map) => inventoryScopeId(map) === leftScope), 'on_group_exit')
    }
    this.defeatedEnemies.leaveMap(this.map.id)
    this.map = map
    this.loot.clear()
    this.effects.clear()
    this.waitingEnemies = []
    this.passableNpcIds.clear()
    this.setEnemies(enemies)
    this.events = this.eventsOn(this.map.id)
    this.rebuildCollisionMap()
    this.rebuildObjectCollisionMap()
    this.entrance = this.dryPlace(entry)
    this.placePlayer(this.entrance)
    this.updateCamera()
    this.fighting = []
    this.onEvent?.({ type: 'mapEntered', mapId: this.map.id })
    this.onMapChange?.(this.map)
    // The music of a boss begins with the arrival, not after the fade of a warp.
    this.reportFights()
  }

  private render(): void {
    const ctx = this.ctx

    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, VIEWPORT_W, VIEWPORT_H)

    if (this.activeTransition) {
      this.renderTransition(this.activeTransition)
    } else {
      this.renderMap()
    }

    const values = hudValues(this.playerState, this.map, this.mapGroups, this.menu.items.usableSlots)
    if (this.menu.isOpen) drawPauseMenu(ctx, this.menu, values, mapOverview(this.map, this.mapGroups, this.maps, this.playerState), this.hudIcons)
    const fade = this.warpFade ? Math.max(0, 1 - Math.abs(1 - this.warpFade.elapsed / 0.2)) : 0
    this.dialogueBox.render(this.dialogue.view, (1 - fade) * (this.paused ? 0.45 : 1))
    drawHud(ctx, values, this.hudIcons, this.hudOptions)

    if (this.checkpointNotice > 0 && !this.menu.isOpen && !this.dialogue.isOpen && !this.activeTransition) {
      ctx.save()
      ctx.fillStyle = 'rgba(13,17,23,0.94)'
      ctx.fillRect(22, 20, 116, 16)
      ctx.font = '8px monospace'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#d6dee8'
      ctx.fillText('Checkpoint activated', VIEWPORT_W / 2, 28)
      ctx.restore()
    }

    if (this.warpFade) {
      ctx.fillStyle = `rgba(0,0,0,${fade})`
      ctx.fillRect(0, 0, VIEWPORT_W, VIEWPORT_H)
    }

    if (this.paused) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)'
      ctx.fillRect(0, 0, VIEWPORT_W, VIEWPORT_H)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 14px monospace'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('PAUSED', VIEWPORT_W / 2, VIEWPORT_H / 2)
    }
    // Last, so that it stays readable while the game is paused.
    if (this.overlay.isVisible && !this.activeTransition && !this.menu.isOpen && !this.dialogue.isOpen) this.renderOverlay()
  }

  private renderOverlay(): void {
    this.ctx.save()
    this.ctx.translate(0, HUD_H)
    this.clipToPlayfield(() => this.overlay.draw(this.ctx, this.camera, this.player, this.reachWorld, this.enemyRanges()))
    this.ctx.restore()
  }

  private enemyRanges(): Rect[] {
    const { tileWidth, tileHeight } = this.map
    return this.livingEnemies.flatMap(({ collisionBox: { x, y, width, height }, currentRange }) => (currentRange === null ? [] : [{
      x: x + width / 2 - currentRange * tileWidth, y: y + height / 2 - currentRange * tileHeight, width: 2 * currentRange * tileWidth, height: 2 * currentRange * tileHeight,
    }]))
  }

  private renderMap(): void {
    this.ctx.save()
    this.ctx.translate(0, HUD_H)
    this.renderBelowPlayer(this.map, this.camera)
    this.clipToPlayfield(() => this.drawActors([
      ...this.npcsOn(this.map).map((npc) => ({ actor: npc, image: npc.image, x: npc.pixelX, y: npc.pixelY })),
      ...this.enemies.map((enemy) => ({ actor: enemy, image: enemy.image, x: enemy.pixelX, y: enemy.pixelY })),
      { actor: this.player, image: this.spriteImage, x: this.player.pixelX, y: this.player.pixelY },
    ], this.camera))
    this.renderAbovePlayer(this.map, this.camera)
    if (!this.effects.isEmpty) this.clipToPlayfield(() => this.effects.draw(this.ctx, this.camera))
    if (!this.cues.isEmpty) this.clipToPlayfield(() => this.cues.draw(this.ctx, this.camera))
    this.ctx.restore()
  }

  /** Draws both maps like in normal play. */
  private renderTransition(transition: ScreenTransition): void {
    const { origin } = transition
    const camera = transitionCamera(transition)
    const view = (x: number, y: number): CameraView => ({ x, y, viewportW: this.camera.viewportW, viewportH: this.camera.viewportH })
    const fromView = view(camera.x, camera.y)
    const toView = view(camera.x - origin.x, camera.y - origin.y)

    this.ctx.save()
    this.ctx.translate(0, HUD_H)
    this.renderBelowPlayer(transition.fromMap, fromView)
    this.renderBelowPlayer(transition.toMap, toView)
    const position = transitionPlayerPosition(transition)
    const sprite = this.player.originAt(position.x, position.y)
    this.clipToPlayfield(() => this.drawActors([
      ...this.npcsOn(transition.fromMap).map((npc) => ({ actor: npc, image: npc.image, x: npc.pixelX, y: npc.pixelY })),
      ...this.npcsOn(transition.toMap).map((npc) => ({ actor: npc, image: npc.image, x: npc.pixelX + origin.x, y: npc.pixelY + origin.y })),
      ...this.enemies.map((enemy) => ({ actor: enemy, image: enemy.image, x: enemy.pixelX, y: enemy.pixelY })),
      ...this.nextEnemies.map((enemy) => ({ actor: enemy, image: enemy.image, x: enemy.pixelX + origin.x, y: enemy.pixelY + origin.y })),
      { actor: this.player, image: this.spriteImage, x: sprite.x, y: sprite.y },
    ], camera))
    this.renderAbovePlayer(transition.fromMap, fromView)
    this.renderAbovePlayer(transition.toMap, toView)
    this.ctx.restore()
  }

  /** Who stands further down is in front. At the same height, the last one of the list is. */
  private drawActors(actors: DrawnActor[], camera: Point): void {
    const lowerEdge = ({ actor, y }: DrawnActor) => y + actor.collisionOffsetY + actor.collisionHeight
    for (const { actor, image, x, y } of actors.sort((a, b) => lowerEdge(a) - lowerEdge(b))) {
      const isDying = (actor instanceof EnemyEntity && actor.isDefeated) || (actor === this.player && this.player.isDying)
      const inverted = !(actor instanceof NpcFigure) && this.cues.isInverted(actor) && !isDying
      if (inverted) {
        this.ctx.save()
        this.ctx.filter = 'invert(100%)'
      }
      actor.drawAt(this.ctx, image, Math.round(x - camera.x), Math.round(y - camera.y))
      if (inverted) this.ctx.restore()
    }
  }

  /** Held art can be larger than the player. It must not reach the HUD. Call it with the playfield as origin. */
  private clipToPlayfield(draw: () => void): void {
    this.ctx.save()
    this.ctx.beginPath()
    this.ctx.rect(0, 0, VIEWPORT_W, GAME_VIEWPORT_H)
    this.ctx.clip()
    draw()
    this.ctx.restore()
  }

  private renderBelowPlayer(map: LoadedMap, camera: CameraView): void {
    this.renderLayer(map, 'background', camera)
    this.renderObjects(map, camera)
    if (map === this.map) this.loot.draw(this.ctx, camera, this.hudIcons)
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
      if (!isPresent(object, this.objectTypeMap) || this.cues.isHidden(object)) continue

      const objectType = this.objectTypeMap.get(String(object.objectTypeId))
      if (!objectType) continue

      const slide = this.activeSlide?.object.id === object.id ? this.activeSlide : null
      const spawn = this.spawnAnimations.find((animation) => animation.object.id === object.id)
      const slid = slide ? slideOffset(slide, map) : { x: 0, y: 0 }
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
      const screenX = object.x * map.tileWidth + slid.x - camera.x
      const screenY = object.y * map.tileHeight + slid.y - camera.y + spawnOffsetY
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

  private rebuildCollisionMap(): void {
    this.collision = new CollisionMap(this.map, this.tileHitboxes, this.passableNpcIds)
  }

  private rebuildObjectCollisionMap(): void {
    this.objectCollision = this.buildObjectCollisionMap()
  }

  private updateSlide(dt: number): void {
    const slide = this.activeSlide
    if (!slide) return

    const start = slide.progress
    const steps = Math.ceil(dt / SLIDE_STEP_SECONDS)
    // The slide ends early when its block is reset because the player respawns.
    for (let step = 1; step <= steps && !this.isInterrupted && this.activeSlide === slide; step += 1) {
      slide.progress = Math.min(1, start + (dt / slide.duration) * (step / steps))
      this.player.hold(dt / steps)
      if (slide.hasPlayer) slide.hasPlayer = this.movePlayerWithBlock(slide)
      if (slide.progress === 1) this.finishSlide(slide)
      this.checkCollectibleContact()
      this.checkWater()
      this.checkContacts(slide.hasPlayer ? slide.object : null)
      this.checkHazardContact()
    }
  }

  /** Returns false if something became solid in the way since the start. The player then stays in front of it. */
  private movePlayerWithBlock(slide: ActiveSlide): boolean {
    const target = this.positionBehind(slide, slideOffset(slide, this.map))
    const { x, y } = this.player.walkingArea
    const distance = Math.abs(target.x - x) + Math.abs(target.y - y)
    const free = this.player.freeDistance(slide.direction, distance, this.collision, this.buildObjectCollisionMap(new Set([slide.object.id])))
    if (free === distance) {
      this.player.setPosition(target.x, target.y)
      return true
    }
    const delta = directionDelta(slide.direction)
    this.player.setPosition(x + delta.x * free, y + delta.y * free)
    return false
  }

  /** Where the walking area of the player touches the block. The position across the push does not change. */
  private positionBehind({ object, direction }: Pick<ActiveSlide, 'object' | 'direction'>, offset: Point = { x: 0, y: 0 }): Point {
    const { tileWidth, tileHeight } = this.map
    const objectType = this.objectTypeMap.get(String(object.objectTypeId))
    const span = objectType ? objectSpan(objectType) : { x: 1, y: 1 }
    const left = object.x * tileWidth + offset.x
    const top = object.y * tileHeight + offset.y
    const { x, y, width, height } = this.player.walkingArea
    switch (direction) {
      case 'right': return { x: left - width, y }
      case 'left': return { x: left + span.x * tileWidth, y }
      case 'down': return { x, y: top - height }
      case 'up': return { x, y: top + span.y * tileHeight }
    }
  }

  private finishSlide(slide: ActiveSlide): void {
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

    const start = this.positionBehind({ object: blockedObj, direction })
    const delta = directionDelta(direction)
    // Between -1 and 1 px, because the player does not stop exactly at the block.
    const { x, y } = this.player.walkingArea
    const gap = (start.x - x) * delta.x + (start.y - y) * delta.y
    const cellSize = delta.x === 0 ? this.map.tileHeight : this.map.tileWidth
    const others = this.buildObjectCollisionMap(new Set([blockedObj.id]))
    const slide = planBlockSlide(blockedObj, objectSpan(objectType), direction, {
      map: this.map,
      collision: this.collision,
      objectCollisionWithout: () => ({ isSolid: (x, y) => others.isSolid(x, y) || this.livingEnemies.some((enemy) => enemy.covers(x, y)) }),
      canPlayerFollow: (cells) => {
        const distance = gap + cells * cellSize
        return this.player.freeDistance(direction, distance, this.collision, others) === distance
      },
    }, this.pushDuration)
    if (!slide) return false

    this.player.setPosition(start.x, start.y)
    this.activeSlide = {
      object: blockedObj,
      direction,
      hasPlayer: true,
      fromX: blockedObj.x,
      fromY: blockedObj.y,
      toX: slide.toX,
      toY: slide.toY,
      progress: 0,
      duration: slide.duration,
    }
    this.soundWorld('push')
    this.rebuildObjectCollisionMap()
    return true
  }

  // ── Water ──────────────────────────────────────────────────────────────────

  /** An owned item is enough. It needs no slot. */
  private get canSwim(): boolean {
    const { ownedItems } = this.playerState.inventory
    return this.playerCanSwim || this.equipment.items.some(({ id, grantsSwimming }) => grantsSwimming && ownedItems.has(id))
  }

  /** Whether the player would drown at the position. */
  private isDangerousWater({ x, y }: Point, map: LoadedMap): boolean {
    const { width, height } = this.player.walkingArea
    return !this.canSwim && this.water.has(map, { x: Math.floor((x + width / 2) / map.tileWidth), y: Math.floor((y + height / 2) / map.tileHeight) })
  }

  /** After every movement of the player, and in case it has lost its skill. Returns whether it drowns. */
  private checkWater(): boolean {
    if (this.isInterrupted || this.player.isDrowning) return false
    this.player.isInWater = this.water.has(this.map, { x: this.player.tileX, y: this.player.tileY })
    if (!this.player.isInWater) {
      const { x, y } = this.player.walkingArea
      this.shore = { x, y }
      this.isStranded = false
      return false
    }
    if (this.isStranded || this.canSwim) return false
    this.cancelAction()
    this.cancelCrossing()
    this.player.endShift()
    this.input.discardPressed()
    if (this.activeSlide) this.activeSlide.hasPlayer = false
    if (!this.player.playOnce('drown')) this.returnToShore()
    return true
  }

  /** The world goes on, but nothing can happen to the player. */
  private updateDrowning(dt: number): void {
    this.player.hold(dt)
    this.updateSlide(dt)
    if (this.isInterrupted) return
    if (this.player.updatePlayOnce(dt)) this.returnToShore()
    this.updateEnemies(dt, true)
    this.updateCamera()
  }

  private returnToShore(): void {
    this.player.endPlayOnce()
    const { x, y } = this.player.walkingArea
    const place = this.safePlace(this.shore ?? { x, y })
    this.placePlayer(place)
    this.isStranded = this.isDangerousWater(place, this.map)
    // A portal on the shore must wait like after an arrival.
    this.eventActivations.arrive(this.events, { x: this.player.tileX, y: this.player.tileY })
  }

  /** For a place where the player has not walked to. */
  private placePlayer({ x, y }: Point): void {
    this.player.setPosition(x, y)
    this.shore = null
    this.isStranded = false
    this.player.isInWater = this.water.has(this.map, { x: this.player.tileX, y: this.player.tileY })
    this.player.updateAnimation(0, false)
  }

  private checkHazardContact(): void {
    if (this.isInterrupted || this.player.isDrowning) return
    const damage = hazardDamage(this.map.objects ?? [], this.objectTypeMap, this.player)
    if (damage !== null) this.hurt(damage)
  }

  private checkCollectibleContact(): void {
    if (this.player.isDrowning) return
    this.collectLoot()
    const target = findCollectible(this.map.objects ?? [], this.objectTypeMap, this.player.collisionBox, this.map)
    if (!target) return

    // The object disappears before the player stands on it.
    if (!this.contacts.has(target.id)) this.triggers.sendFromEmitter(target, 'on_touched')
    this.collectObject(target)
  }

  /** A pickup is gone after the contact, also if the player can take nothing of it. */
  private collectLoot(): void {
    const collected = this.loot.collect(this.player.collisionBox)
    if (collected.length > 0) this.soundReward(giveItems(this.playerState, inventoryScopeId(this.map), collected.map(lootReward), this.equipment.items))
  }

  /** Every contact with an object or an event counts once, until it ends. */
  private checkContacts(blockedBy: MapObject | null): void {
    if (this.outcome || this.player.isDrowning) return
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
    this.eventActivations.stand(this.events, { x: this.player.tileX, y: this.player.tileY })
  }

  private eventsOn(mapId: number): MapEvent[] {
    return [...returnWarpsOn(mapId, this.projectEvents), ...this.mapLoader.eventsFor(mapId)]
  }

  /** A run or a respawn that begins on a return route must not leave the map at once. */
  private holdReturn(): void {
    this.eventActivations.holdReturn(this.events, { x: this.player.tileX, y: this.player.tileY })
  }

  private handleInteraction(): void {
    const delta = directionDelta(this.player.direction)
    const cell = { x: this.player.tileX + delta.x, y: this.player.tileY + delta.y }
    const npcs = this.map.npcs ?? []
    // The conversation goes first, so that one press never does two things.
    const npc = findPlacementAt(npcs, cell)
    const message = npc && npcMessage(npc, this.events)
    if (message) {
      this.eventActivations.talk(message)
      return
    }
    interact({
      objects: this.map.objects ?? [],
      objectTypes: this.objectTypeMap,
      cell,
    }, {
      triggers: this.triggers,
      useEvent: () => this.eventActivations.interact(eventsWithoutSpeaker(this.events, this.mapLoader.spokenMessages(this.map.id)), cell),
      collect: (object) => this.collectObject(object),
      loot: (object) => this.lootObject(object),
      onSwitch: () => this.soundWorld('switch'),
      send: (triggerId) => this.fireTrigger(triggerId),
      say: (text) => this.say(text),
    })
  }

  private useItem({ item, itemId, consume }: ItemRequirement, amount = 1): boolean {
    return tryUseInventoryItem(this.playerState, inventoryScopeId(this.map), item, amount, consume, itemId)
  }

  /** Everything that the player receives at once has one sound. */
  private soundReward(received: Received[]): void {
    const sound = rewardSound(received)
    if (!sound) return
    this.hasItemSounded = true
    this.sounds?.play(sound.cue, this.soundsOfItem(sound.itemId))
  }

  /** Returns false if the item has no sound of its own. */
  private soundItemUse({ item, itemId }: Pick<ItemRequirement, 'item' | 'itemId'>): boolean {
    const cue = cueOfUse({ itemType: item, itemId })
    if (!cue) return false
    this.hasItemSounded = true
    this.soundWorld(cue, this.soundsOfItem(itemId)?.[cue])
    return true
  }

  /** Several objects that do the same at once are heard once. */
  private soundWorld(cue: SoundCue, own?: SoundChoice | null): void {
    const key = `${cue} ${own ?? ''}`
    if (this.isLeavingMap || this.worldSounds.has(key)) return
    this.worldSounds.add(key)
    this.sounds?.play(cue, own ? { [cue]: own } : undefined)
  }

  /** One interaction has one sound, also with several states. Only further states with an own sound or item add another one. */
  private soundStateChange(change: StateChange): void {
    const objectType = typeOfObject(change.object, this.objectTypeMap)
    const own = ownTransitionSound(change, objectType)
    if (!own && change.usedItem && this.soundItemUse(change.usedItem)) return
    if (own || !change.isContinued) this.soundWorld(stateChangeCue(change, objectType), own)
  }

  private soundFootsteps(from: Point): void {
    const { x, y } = this.player.walkingArea
    this.walked += Math.abs(x - from.x) / this.map.tileWidth + Math.abs(y - from.y) / this.map.tileHeight
    if (this.player.isInWater) this.walked = 0
    // The small tolerance hides rounding errors of the summed distances.
    if (this.walked < 1 - 1e-6) return
    this.walked -= 1
    this.sounds?.play('footstep')
  }

  /** Once until the player turns, lets go or gets away. An object that has just answered, such as a locked door, is enough. */
  private soundBump(): void {
    const { walksAgainst, isStopped, direction } = this.player
    if (!walksAgainst || walksAgainst instanceof Actor) {
      this.bumpedTo = null
    } else if (isStopped && this.bumpedTo !== direction) {
      this.bumpedTo = direction
      if (this.worldSounds.size === 0 && !this.isInterrupted) this.soundWorld('bump')
    }
  }

  private soundsOfItem(itemId: string | null | undefined): ProjectSounds | null | undefined {
    return this.equipment.items.find(({ id }) => id === itemId)?.sounds
  }

  /** The object is gone until it is reset. */
  private removeObject(target: MapObject): void {
    this.triggers.cancel(target)
    this.mapLoader.markCollected(this.map.id, target.id)
    this.map.objects = (this.map.objects ?? []).filter((object) => object.id !== target.id)
    this.rebuildObjectCollisionMap()
    this.onEvent?.({ type: 'objectRemoved', mapId: this.map.id, objectId: target.id })
  }

  private collectObject(target: MapObject): void {
    const reward = collectReward(target, this.playerState, inventoryScopeId(this.map))
    if (!reward) return

    if (reward.received) this.soundReward([reward.received])
    this.removeObject(target)
    this.triggers.sendFromEmitter(target, 'on_collected')
  }

  /** The object stays on the map, but has no loot any more. */
  private lootObject(target: MapObject): void {
    const reward = collectReward(target, this.playerState, inventoryScopeId(this.map))
    if (!reward) return

    if (reward.received) this.soundReward([reward.received])
    target.properties = { ...target.properties, interaction: null }
    this.triggers.sendFromEmitter(target, 'on_collected')
  }

  /** Every trigger goes through here, to the objects and then to the events of the current map. */
  private fireTrigger(triggerId: string | null | undefined, chain: TriggerChain = new Set()): void {
    if (!triggerId || this.outcome) return
    this.onEvent?.({ type: 'triggerSent', triggerId })
    this.triggers.receive(triggerId, this.map.objects ?? [], chain)
    this.eventActivations.receive(triggerId, this.events, chain)
  }

  private objectBaseTileIndex(object: MapObject, objectType: ObjectType): number {
    return currentStateDef(object, objectType)?.sprite.tileIndex ?? objectType.config.visual.tileIndex
  }

  private startSpawnAnimation(object: MapObject): void {
    if (this.spawnAnimations.some((animation) => animation.object.id === object.id)) return
    this.spawnAnimations.push({ object, progress: 0, duration: 0.4 })
    this.rebuildObjectCollisionMap()
  }

  private handleGameOver(): void {
    this.finishRun({ kind: 'death' })
  }

  /**
   * Death and victory share one frozen state until the overlay chooses what happens next.
   * After a death, the overlay learns about it when the player has shown its "die" state.
   */
  finishRun(outcome: RunOutcome): void {
    if (this.outcome) return
    this.outcome = outcome
    this.onEvent?.({ type: 'runEnded', outcome: outcome.kind })
    this.cancelCrossing()
    this.activeTransition = null
    this.nextEnemies = []
    this.warpFade = null
    this.loadingWarp = false
    this.mapLoader.cancelTravel()
    this.input.clear()
    this.fighting = []
    this.isOutcomePending = outcome.kind === 'death' && this.player.playOnce('die')
    if (this.isOutcomePending) {
      this.sounds?.finish('playerDeath')
      return
    }
    // Without an animation, the death and the dialog are in the same moment, and one sound is enough.
    if (outcome.kind === 'death') this.sounds?.finish('gameOver', 'playerDeath')
    else this.sounds?.finish('victory')
    this.reportOutcome(outcome)
  }

  private reportOutcome(outcome: RunOutcome): void {
    this.isOutcomePending = false
    this.onOutcome?.(outcome)
  }

  respawn(): void {
    if (this.outcome?.kind !== 'death' || this.isOutcomePending) return
    this.followStory()
    this.outcome = null
    this.waitingEnemies = []
    this.fighting = []
    this.sounds?.reset()
    this.sounds?.play('respawn')
    this.player.endPlayOnce()
    this.input.clear()
    this.cancelAction()
    this.cues.clear()
    this.effects.clear()
    this.overlay.clear()
    this.playerState.heal(this.playerState.health.maxHalfHearts)
    this.player.invincibleTimer = 0
    this.player.endShift()
    this.resetMaps(this.mapLoader.loadedMaps(), 'on_respawn')
    this.defeatedEnemies.respawn()
    // One of them can be the reason, and the others can still have their turn in this tick.
    for (const enemy of this.enemies) enemy.cancelAttack()
    this.checkpointNotice = 0
    if (this.activeSlide) this.activeSlide.hasPlayer = false
    // After the reset, because it can close a door.
    if (this.returnToCheckpoint()) return
    this.setEnemies(this.createEnemies(this.map))
    this.placeAtRespawn()
    this.holdReturn()
    this.updateCamera()
  }

  private returnToCheckpoint(): boolean {
    if (!this.checkpoint) return false
    const { map, position } = this.checkpoint
    const enemies = this.createEnemies(map)
    const entry = findSafePosition(position, map, (cell) => this.positionOn(cell, map), (place) => this.safeForRespawn(place, map, enemies))
    if (!entry) return false
    if (map === this.map) {
      this.setEnemies(enemies)
      this.placePlayer(entry)
      this.updateCamera()
    } else {
      if (this.activeSlide) this.finishSlide(this.activeSlide)
      this.enterMap(map, entry, enemies)
    }
    this.eventActivations.arrive(this.events, { x: this.player.tileX, y: this.player.tileY }, true)
    return true
  }

  /** Objects and one-time events, without triggers. Everything that an object was doing ends. */
  private resetMaps(maps: LoadedMap[], moment: ResetMoment): void {
    for (const map of maps) {
      this.eventActivations.reset(this.eventsOn(map.id), moment)
      const objects = resetObjects(map, this.mapLoader.initialObjects(map.id), this.objectTypeMap, moment)
      for (const object of objects) {
        this.mapLoader.unmarkCollected(map.id, object.id)
        this.stopObject(object)
        this.responses.restore(object)
      }
      if (objects.length > 0) this.onEvent?.({ type: 'objectsReset', mapId: map.id, moment, objectIds: objects.map(({ id }) => id) })
    }
    this.rebuildObjectCollisionMap()
  }

  /** Ends everything that the object was doing, without triggers. */
  private stopObject(object: MapObject): void {
    this.triggers.reset(object)
    this.responses.reset(object)
    if (this.activeSlide?.object === object) this.activeSlide = null
    const spawning = this.spawnAnimations.findIndex((animation) => animation.object === object)
    if (spawning >= 0) this.spawnAnimations.splice(spawning, 1)
  }

  // ── Story ──────────────────────────────────────────────────────────────────

  /**
   * Brings all loaded maps to the current phase. Only at the end of a tick, so that its rules never see a part of the
   * change, and everything is in place before it is drawn.
   */
  private followStory(): void {
    if (this.mapLoader.phaseId !== this.story.phaseId) {
      for (const change of this.mapLoader.enterPhase(this.story.phaseId)) this.applyPhaseChange(change)
    }
    this.admitWaiting()
  }

  private applyPhaseChange({ map, objects, enemies }: MapPhaseChange): void {
    for (const object of objects.removed) this.stopObject(object)
    for (const { object, fields } of objects.changed) {
      if (['objectTypeId', 'position', 'currentState', 'listener'].some((field) => fields.has(field))) this.stopObject(object)
      if (fields.has('objectTypeId')) this.responses.restore(object)
    }
    for (const { id, returns } of [...enemies.placed, ...enemies.changed]) this.defeatedEnemies.changeReturn(map.id, id, returns)
    this.npcsByMap.delete(map)
    if (map === this.activeTransition?.toMap) this.nextEnemies = this.createEnemies(map)
    if (map !== this.map) return

    this.changeEnemies(enemies)
    const actors = [this.player, ...this.livingEnemies]
    this.passableNpcIds.clear()
    for (const npc of map.npcs) if (actors.some((actor) => isInCell(actor, npc, map))) this.passableNpcIds.add(npc.id)
    this.rebuildCollisionMap()
    this.rebuildObjectCollisionMap()
  }

  /** The others go on as they are. One that is just being defeated still shows its last frames. */
  private changeEnemies({ placed, changed, removed }: EnemyChanges): void {
    const replaced = new Set([...removed, ...placed.map(({ id }) => id)])
    const stays = (enemy: EnemyEntity) => enemy.isDefeated || !replaced.has(enemy.id)
    this.waitingEnemies = [...this.waitingEnemies.filter(stays), ...this.createEnemies({ ...this.map, enemies: placed })]
    this.setEnemies(this.enemies.filter(stays))
    for (const settings of changed) {
      const enemy = [...this.enemies, ...this.waitingEnemies].find(({ id }) => id === settings.id)
      enemy?.applySettings(settings)
      // Its music can be another one.
      if (enemy) this.fighting = this.fighting.filter((fighting) => fighting !== enemy)
    }
    // Without any enemy left, nothing else would end the music of the fight.
    if (!this.outcome) this.reportFights()
  }

  /** What the phase has placed where somebody was, as soon as the place is free. */
  private admitWaiting(): void {
    const arriving = this.waitingEnemies.filter((enemy) => !this.isEnemyAt(this.player.walkingArea, [enemy]))
    if (arriving.length > 0) {
      this.waitingEnemies = this.waitingEnemies.filter((enemy) => !arriving.includes(enemy))
      this.setEnemies([...this.enemies, ...arriving])
    }
    if (this.passableNpcIds.size === 0) return
    const actors = [this.player, ...this.livingEnemies]
    const free = this.map.npcs.filter((npc) => this.passableNpcIds.has(npc.id) && !actors.some((actor) => isInCell(actor, npc, this.map)))
    for (const { id } of free) this.passableNpcIds.delete(id)
    if (free.length > 0) this.rebuildCollisionMap()
  }

  /** The player stays on the current map, also when the next one is still loading. */
  private cancelCrossing(): void {
    this.crossingId += 1
    this.pendingTransition = false
  }

  private placeAtRespawn(): void {
    const { spawnPoint } = this.map
    if (spawnPoint) {
      this.placeAwayFromDanger(this.positionOn(spawnPoint, this.map))
      return
    }
    // A hazard at the entrance would kill the player again and again.
    this.placePlayer(this.safePlace(this.entrance))
  }

  /** The preferred position is only changed if an enemy, an NPC or water is there. */
  private placeAwayFromDanger(preferred: Point): void {
    this.placePlayer(this.isEnemyAt(preferred) || this.isNpcAt(preferred) || this.isDangerousWater(preferred, this.map) ? this.safePlace(preferred) : preferred)
  }

  /** Where the player arrives on the current map: on the nearest safe cell instead of in water where it would drown. */
  private dryPlace(entry: Point): Point {
    return this.isDangerousWater(entry, this.map) ? this.safePlace(entry) : entry
  }

  /** The preferred position on the current map, or the nearest safe cell. */
  private safePlace(preferred: Point): Point {
    const enemies = this.livingEnemies
    return safePosition(preferred, this.map, (cell) => this.positionOn(cell, this.map), (place) => this.safeForRespawn(place, this.map, enemies))
  }

  /** Where the player stands on a cell of the map. */
  private positionOn(cell: Point, map: LoadedMap): Point {
    return standingPosition(cell, this.player.walkingArea, map)
  }

  private safeForRespawn(position: Point, map: LoadedMap, enemies: EnemyEntity[]): boolean {
    const { width, height } = this.player.walkingArea
    return canEnter(this.player, position, map, this.tileHitboxes, this.objectTypeMap)
      && !hazardAt(map.objects ?? [], this.objectTypeMap, Math.floor((position.x + width / 2) / map.tileWidth), Math.floor((position.y + height / 2) / map.tileHeight))
      && !this.isEnemyAt(position, enemies)
      && !this.isDangerousWater(position, map)
  }

  /** Whether the player would be inside of an enemy at the position, or be hurt by it at once. */
  private isEnemyAt(position: Point, enemies = this.livingEnemies): boolean {
    const box = this.player.collisionBoxAt(position.x, position.y)
    return enemies.some(({ collisionBox, kind }) => (kind.touchDamage > 0 ? areTouching : areOverlapping)(box, collisionBox))
  }

  /** Whether the player would be stuck in an NPC at the position. */
  private isNpcAt({ x, y }: Point): boolean {
    const { width, height } = this.player.walkingArea
    const { tileWidth, tileHeight } = this.map
    return (this.map.npcs ?? []).some((npc) => areOverlapping({ x, y, width, height }, { x: npc.x * tileWidth, y: npc.y * tileHeight, width: tileWidth, height: tileHeight }))
  }

  private async warp(target: WarpDestination): Promise<boolean> {
    if (this.loadingWarp || this.warpFade || this.activeTransition || this.activeSlide || this.player.isShifted || this.player.isDrowning) return false
    if (target.mapId !== this.map.id && !this.maps.some(map => map.id === target.mapId)) return false
    this.cancelCrossing()
    const crossingId = this.crossingId
    this.loadingWarp = true
    const from = this.map
    const map = await this.mapLoader.loadMap(target.mapId, true).catch(() => null)
    if (crossingId !== this.crossingId) return false
    this.loadingWarp = false
    // A respawn on another map finishes the runs of this one, and these can send the trigger of a warp.
    if (!map || map.projectId !== this.map.projectId || this.map !== from) return false

    const entry = this.positionOn(target, map)
    const enemies = map === this.map ? this.livingEnemies : this.createEnemies(map)
    if (!canEnter(this.player, entry, map, this.tileHitboxes, this.objectTypeMap, enemies)) return false
    this.cancelAction()
    this.soundWorld('warp')
    this.warpFade = {
      elapsed: 0,
      arrive: () => {
        if (map === this.map) {
          this.placePlayer(this.dryPlace(entry))
          this.updateCamera()
        } else {
          this.cues.clear()
          this.overlay.clear()
          // Not the ones from before the fade, because the story can have gone on.
          this.enterMap(map, entry, this.createEnemies(map))
        }
        this.eventActivations.arrive(this.events, { x: this.player.tileX, y: this.player.tileY })
      },
    }
    return true
  }

  private async handleCrossing(direction: ScreenTransitionDirection): Promise<void> {
    if (this.pendingTransition || this.activeTransition) return
    this.pendingTransition = true
    const crossingId = this.crossingId

    const mapPixelW = this.map.width * this.map.tileWidth
    const mapPixelH = this.map.height * this.map.tileHeight
    this.player.clampWithin(mapPixelW, mapPixelH)

    const neighborMap = await this.loadNeighbor(direction)
    if (crossingId !== this.crossingId) return

    const entry = neighborMap && entryPosition(direction, this.player.walkingArea, neighborMap)
    const nextEnemies = neighborMap ? this.createEnemies(neighborMap) : []
    if (!entry || !canEnter(this.player, entry, neighborMap, this.tileHitboxes, this.objectTypeMap, nextEnemies)) {
      this.pendingTransition = false
      return
    }
    this.cancelAction()
    this.cues.clear()
    this.effects.clear()
    this.overlay.clear()
    if (this.activeSlide) this.activeSlide.hasPlayer = false
    this.nextEnemies = nextEnemies
    this.activeTransition = startTransition({ direction, fromMap: this.map, toMap: neighborMap, entry, player: this.player, camera: this.camera })
  }

  /** Null without a neighbor, or if it cannot be loaded. */
  private async loadNeighbor(direction: ScreenTransitionDirection): Promise<LoadedMap | null> {
    try {
      const neighborId = await this.mapLoader.resolveNeighborId(this.map, direction)
      return neighborId ? await this.mapLoader.loadMap(neighborId) : null
    } catch {
      return null
    }
  }
}

function isInCell({ walkingArea }: Actor, { x, y }: Point, { tileWidth, tileHeight }: TileSize): boolean {
  return areOverlapping(walkingArea, { x: x * tileWidth, y: y * tileHeight, width: tileWidth, height: tileHeight })
}

/** How far a sliding block is from its start. In whole pixels, so that rounding opens no gap to the player. */
function slideOffset(slide: ActiveSlide, { tileWidth, tileHeight }: TileSize): Point {
  const eased = easeInOut(slide.progress)
  return {
    x: Math.round((slide.toX - slide.fromX) * tileWidth * eased),
    y: Math.round((slide.toY - slide.fromY) * tileHeight * eased),
  }
}

function spawnDropOffset(progress: number, tileHeight: number): number {
  const t = Math.max(0, Math.min(1, progress))
  return t < 0.7
    ? -(1 - t / 0.7) * tileHeight
    : Math.sin(((t - 0.7) / 0.3) * Math.PI) * tileHeight * 0.2
}
