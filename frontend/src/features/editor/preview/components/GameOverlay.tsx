import { Box, Button, Tooltip, Typography } from '@mui/material'
import { type MouseEvent, useEffect, useRef, useState } from 'react'
import { areaMusic } from '../../model/areaMusic'
import { BUNDLED_CLIPS, type AudioClip } from '../../model/audioClips'
import { withoutBlockedColors } from '../../model/colorRemoval'
import type { Equipment } from '../../model/equipment'
import { hudOptions, type HudSettings } from '../../model/hudSettings'
import { effectClips, type ProjectSounds, transitionClips } from '../../model/soundCues'
import { soundAction } from '../../model/soundEvent'
import type { StoryPhase } from '../../model/story'
import type { SpriteDefinition } from '../../model/sprite'
import type { EnemyType, EntryPoint, GameMap, MapEvent, MapGroup, ObjectType, PlayerConfig, Tileset } from '../../model/types'
import { useAppSelector } from '../../../../app/hooks'
import { selectAuthToken } from '../../../auth/model/authSlice'
import { dialogPrimaryButtonSx } from '../../components/dialogButtonStyles'
import { resolveObjectTypes } from '../../model/objectSolidity'
import { drawFilteredTile } from '../../model/tilePixels'
import { buildTileHitboxMap, findWaterTiles } from '../collisionMetadata'
import { GameAudio } from '../audio/GameAudio'
import { GameSoundtrack } from '../audio/GameSoundtrack'
import { readSoundSettings, type SoundSettings, writeSoundSettings } from '../audio/soundSettings'
import { GameEngine } from '../engine/GameEngine'
import { ContactLegend } from './ContactLegend'
import { SoundControls } from './SoundControls'
import { RunOutcomeDialog } from './RunOutcomeDialog'
import { PreviewMapLoader } from '../engine/PreviewMapLoader'
import type { RunOutcome, TileImageMap } from '../engine/types'
import { hudIconImages, hudIconSpriteIds } from '../hudIconImages'
import { destructionEffectSpriteIds, enemyHeldSpriteIds, heldSpriteIds, iconSpriteIds, itemIcons, loadEnemyKinds, loadSpriteImages, npcSpriteIds, withPartSprites } from '../spriteImages'
import { stateSpriteIds } from '../../model/spriteParts'
import { ImageLoadError, loadImage } from '../loadImage'
import { mapWithTileSize, tileImageSources } from '../runtimeTiles'
import { loadEventsOfMaps } from '../loadEventsOfMaps'

/** Above everything of the editor, also its dialogs and tooltips. */
const OVERLAY_Z_INDEX = 9999

interface GameOverlayProps {
  map: GameMap
  events: MapEvent[]
  tilesets: Tileset[]
  objectTypes: ObjectType[]
  mapGroups: MapGroup[]
  /** All maps of the project, for the overview in the menu of the game. */
  maps: GameMap[]
  /** The named phases of the project. Every run starts before the first one, whatever the editor shows. */
  storyPhases: StoryPhase[]
  sprite: SpriteDefinition
  /** All sprites of the project, for the images of items, NPCs and the HUD. */
  sprites: SpriteDefinition[]
  /** All of the project, because the player can get to other maps. */
  enemyTypes: EnemyType[]
  equipment: Equipment
  hudSettings: HudSettings | null
  /** The uploaded music and effects of the project. */
  audioClips: AudioClip[]
  sounds: ProjectSounds
  spriteImageSrc: string
  projectStart?: EntryPoint | null
  spawnPoint: Omit<EntryPoint, 'mapId'>
  playerConfig: PlayerConfig
  paused: boolean
  onClose: () => void
}

function computeScale(): number {
  return Math.max(1, Math.floor(Math.min(window.innerWidth / 160, (window.innerHeight - 32) / 144)))
}

export function GameOverlay(props: GameOverlayProps) {
  const { map, events, tilesets, objectTypes, mapGroups, maps, storyPhases, sprite, sprites, enemyTypes, equipment, hudSettings, audioClips, sounds, spriteImageSrc, spawnPoint, playerConfig, paused, onClose } = props

  const textRef = useRef<HTMLCanvasElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<GameEngine | null>(null)
  const audioRef = useRef<GameAudio | null>(null)
  const pausedRef = useRef(paused)
  const showsContactsRef = useRef(false)
  const authToken = useAppSelector(selectAuthToken)
  const [scale, setScale] = useState(computeScale)
  const [failure, setFailure] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [mapName, setMapName] = useState(map.name)
  const [showsContacts, setShowsContacts] = useState(false)
  const [sound, setSound] = useState(readSoundSettings)

  const [outcome, setOutcome] = useState<RunOutcome | null>(null)
  const restarting = useRef(false)
  const choosing = useRef(false)
  const projectStart = props.projectStart
  const canRestart = !!projectStart && (projectStart.mapId === map.id || maps.some(candidate => candidate.id === projectStart.mapId))

  const retry = () => {
    setFailure(null)
    setAttempt((current) => current + 1)
  }

  const choose = (restart: boolean) => {
    if (!choosing.current) return
    choosing.current = false
    setOutcome(null)
    if (restart) {
      restarting.current = true
      retry()
    } else {
      engineRef.current?.respawn()
      canvasRef.current?.focus()
    }
  }

  const changeSound = (settings: SoundSettings) => {
    setSound(settings)
    writeSoundSettings(settings)
    audioRef.current?.setSettings(settings)
  }

  const toggleContacts = (event: MouseEvent) => {
    const next = !showsContacts
    setShowsContacts(next)
    showsContactsRef.current = next
    engineRef.current?.showContacts(next)
    // After a click, the button must not react to the space bar during the game. With the keyboard, it keeps the focus.
    if (event.detail > 0) canvasRef.current?.focus()
  }

  useEffect(() => {
    const handleResize = () => setScale(computeScale())
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  useEffect(() => {
    let cancelled = false
    let engine: GameEngine | null = null
    let loader: PreviewMapLoader | undefined
    const loadingEvents = new AbortController()
    const focusedBefore = document.activeElement
    const clipUrls = new Map([...audioClips, ...BUNDLED_CLIPS].map(({ reference, audioUrl }) => [reference, audioUrl]))
    // Read again, because they can have changed since the last start.
    const audio = new GameAudio({ settings: readSoundSettings(), urlOf: (reference) => clipUrls.get(reference) ?? null })
    audioRef.current = audio
    if (pausedRef.current) audio.pause()
    const soundtrack = new GameSoundtrack({ sounds, audio })
    const runtimeObjectTypes = resolveObjectTypes(objectTypes, tilesets)
    // The first swing would otherwise be too late to be heard.
    audio.preloadEffects([...transitionClips(runtimeObjectTypes), ...effectClips([sounds, ...[...equipment.items, ...equipment.actionSets].map((owner) => owner.sounds), ...enemyTypes.map(({ config }) => config.sounds)])])
    const enterMap = (entered: GameMap, projectEvents: MapEvent[]) => {
      // The list has the latest music. An open map with unsaved changes can have an older one.
      const listed = maps.find(({ id }) => id === entered.id) ?? entered
      soundtrack.enterMap(areaMusic(listed, mapGroups, sounds), listed.fightMusic)
      audio.preloadEffects(projectEvents.flatMap(({ mapId, type, properties }) => {
        const action = mapId === entered.id && type === 'sound' ? soundAction(properties) : null
        return action?.action === 'effect' ? [action.clip] : []
      }))
    }

    const run = async () => {
      const start = restarting.current ? projectStart : null
      let startMap = map
      let startEvents = events
      if (start && start.mapId !== map.id) {
        loader = new PreviewMapLoader(map, events, authToken)
        const loaded = await loader.loadMap(start.mapId, true)
        if (cancelled) return
        if (!loaded || loaded.projectId !== map.projectId) {
          setFailure('Game Start could not be loaded.')
          return
        }
        startMap = loaded
        startEvents = loader.eventsFor(loaded.id)
      }
      // The player can reach the destination of a bidirectional warp before the map of the warp is loaded.
      const otherEvents = await loadEventsOfMaps(maps.map(({ id }) => id).filter((id) => id !== map.id), authToken, loadingEvents.signal).catch(() => null)
      if (cancelled) return
      if (!otherEvents) {
        setFailure('The events of some maps could not be loaded.')
        return
      }
      const projectEvents = [...events, ...otherEvents]
      // Load sprite sheet and apply background color removal
      const spriteImg = await loadImage(spriteImageSrc, sprite.name)
      const processedSprite = withoutBlockedColors(spriteImg, sprite.blockedColors)
      const boundActionIds = (playerConfig.loadout?.actionBindings ?? []).map(({ spriteActionId }) => spriteActionId)
      const spriteImages = await loadSpriteImages([
        ...iconSpriteIds(equipment.items), ...heldSpriteIds(sprite, boundActionIds), ...stateSpriteIds(sprite.states), ...enemyHeldSpriteIds(enemyTypes, sprites), ...hudIconSpriteIds(hudSettings),
        // The player can get to other maps.
        ...withPartSprites([...[map, startMap, ...maps].flatMap(npcSpriteIds), ...destructionEffectSpriteIds(runtimeObjectTypes)], sprites),
      ], sprites, loadImage)

      const enemyKinds = await loadEnemyKinds(enemyTypes, sprites, loadImage)

      // Load each individual environment tile image by tileset+index.
      const tileImages: TileImageMap = new Map()
      await Promise.all(
        tilesets.flatMap((tileset) => {
          const { sheetTiles, singleTiles } = tileImageSources(tileset)
          if (sheetTiles) {
            return [loadImage(tileset.imageUrl, tileset.name).then((image) => {
              for (const { key, source, pixels } of sheetTiles) {
                const canvas = document.createElement('canvas')
                canvas.width = source.width
                canvas.height = source.height
                const ctx = canvas.getContext('2d')
                if (ctx) drawFilteredTile(ctx, image, source, pixels)
                tileImages.set(key, canvas)
              }
            })]
          }
          return singleTiles.map(async ({ key, imageUrl }) => {
            // The game also works without a single tile, which is then not drawn.
            const img = await loadImage(imageUrl, tileset.name).catch(() => null)
            if (img) tileImages.set(key, img)
          })
        }),
      )

      if (cancelled || !canvasRef.current) return

      engine = new GameEngine(
        canvasRef.current,
        mapWithTileSize(startMap, tilesets),
        startEvents,
        {
          tilesets, objectTypes: runtimeObjectTypes, tileImages, tileHitboxes: buildTileHitboxMap(tilesets), waterTiles: findWaterTiles(tilesets),
          mapGroups, maps, projectEvents, storyPhases,
          equipment, itemIcons: itemIcons(equipment.items, spriteImages),
          hudIcons: hudIconImages(hudSettings, spriteImages), hudOptions: hudOptions(hudSettings),
          enemyKinds,
          npcSprites: spriteImages,
          effectSprites: spriteImages,
          heldImages: new Map([...spriteImages].map(([id, { image }]) => [id, image])),
        },
        {
          authToken,
          sounds: soundtrack,
          onMapChange: (nextMap) => {
            setMapName(nextMap.name)
            enterMap(nextMap, projectEvents)
          },
          onOutcome: result => {
            if (cancelled || choosing.current) return
            choosing.current = true
            setOutcome(result)
          },
        },
        sprite,
        processedSprite,
        start ?? spawnPoint,
        playerConfig,
        textRef.current?.getContext('2d'),
      )
      setMapName(startMap.name)
      engineRef.current = engine
      // The button can be used while the images load.
      if (showsContactsRef.current) engine.showContacts(true)
      engine.start()
      enterMap(startMap, projectEvents)
      // Otherwise, Enter in the menu of the game would press the button that started the preview.
      canvasRef.current.focus()
      // The preview can be paused while the images load.
      if (pausedRef.current) engine.pause()
    }

    run().catch((error: unknown) => {
      if (cancelled) return
      const isImageError = error instanceof ImageLoadError
      if (!isImageError) console.error('Could not start the preview', error)
      setFailure(isImageError ? error.message : 'An unexpected error occurred.')
    })

    return () => {
      cancelled = true
      loader?.cancel()
      loadingEvents.abort()
      engine?.stop()
      engineRef.current = null
      audio.dispose()
      audioRef.current = null
      if (focusedBefore instanceof HTMLElement) focusedBefore.focus()
    }
    // Props are captured at mount time or on a retry — engine is not rebuilt on prop changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt])

  useEffect(() => {
    pausedRef.current = paused
    if (paused) audioRef.current?.pause()
    else audioRef.current?.resume()
    const engine = engineRef.current
    if (!engine) return
    if (paused) {
      engine.pause()
    } else {
      engine.resume()
    }
  }, [paused])

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (choosing.current && (e.key === 'F10' || (e.repeat && (e.key === 'Enter' || e.key === ' ')))) {
        e.preventDefault()
        e.stopImmediatePropagation()
        return
      }
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
      if (e.key === 'Backspace') {
        e.preventDefault()
      }
    }
    window.addEventListener('keydown', handleEscape, { capture: true })
    return () => window.removeEventListener('keydown', handleEscape, { capture: true })
  }, [onClose])

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: OVERLAY_Z_INDEX,
        background: '#000',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {outcome && <RunOutcomeDialog outcome={outcome} canRestart={canRestart}
        onRestart={() => choose(true)} onRespawn={() => choose(false)} onClose={onClose} />}
      {/* HUD bar */}
      <div
        style={{
          height: 32,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 12px',
          background: 'rgba(0,0,0,0.7)',
          fontSize: 11,
          fontFamily: 'monospace',
          color: '#6a737d',
        }}
      >
        <span style={{ flexShrink: 0 }}>{mapName}</span>
        {showsContacts && <ContactLegend />}
        <button
          type="button"
          aria-pressed={showsContacts}
          onClick={toggleContacts}
          style={{
            flexShrink: 0,
            marginLeft: 'auto',
            marginRight: 12,
            height: 24,
            padding: '0 8px',
            borderRadius: 8,
            border: 'none',
            background: showsContacts ? 'rgba(93,158,255,0.22)' : 'rgba(255,255,255,0.06)',
            color: showsContacts ? '#79b8ff' : '#8b949e',
            font: 'inherit',
            cursor: 'pointer',
          }}
        >
          Show contacts
        </button>
        <SoundControls settings={sound} onChange={changeSound} onDone={() => canvasRef.current?.focus()} />
        <Tooltip title="Close preview (Esc)" describeChild slotProps={{ popper: { sx: { zIndex: OVERLAY_Z_INDEX + 1 } } }}>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: '#6a737d',
              cursor: 'pointer',
              fontSize: 18,
              lineHeight: 1,
              padding: '0 4px',
            }}
          >
            ×
          </button>
        </Tooltip>
      </div>

      {/* Canvas */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {failure ? (
          <Box role="alert" sx={{ px: 3, textAlign: 'center' }}>
            <Typography sx={{ fontSize: 14, fontWeight: 600, color: 'text.primary', mb: 0.75 }}>Could not start the preview</Typography>
            <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 2 }}>{failure}</Typography>
            <Button variant="contained" onClick={retry} sx={dialogPrimaryButtonSx}>Try again</Button>
          </Box>
        ) : <div style={{ position: 'relative', flexShrink: 0 }}>
          <canvas
            ref={canvasRef}
            width={160}
            height={144}
            tabIndex={0}
            autoFocus
            style={{
              display: 'block',
              imageRendering: 'pixelated',
              width: 160 * scale,
              height: 144 * scale,
              outline: 'none',
            }}
          />
          <canvas
            ref={textRef}
            aria-hidden="true"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
          />
        </div>}
      </div>
    </div>
  )
}
