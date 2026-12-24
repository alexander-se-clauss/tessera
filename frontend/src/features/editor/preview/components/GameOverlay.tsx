import { Box, Button, Typography } from '@mui/material'
import { useEffect, useRef, useState } from 'react'
import type { GameMap, MapEvent, ObjectType, PlayerConfig, Tileset } from '../../model/types'
import type { SpriteDefinition } from '../../sprites/types/sprite'
import { applyColorRemoval } from '../../sprites/utils/colorRemoval'
import { useAppSelector } from '../../../../app/hooks'
import { selectAuthToken } from '../../../auth/model/authSlice'
import { dialogPrimaryButtonSx } from '../../components/dialogButtonStyles'
import { resolveObjectTypeSolidity } from '../../model/objectSolidity'
import { drawFilteredTile } from '../../model/tilePixels'
import { buildTileHitboxMap } from '../collisionMetadata'
import { GameEngine } from '../engine/GameEngine'
import { tileAssetKey, type TileImageMap } from '../engine/types'

interface GameOverlayProps {
  map: GameMap
  events: MapEvent[]
  tilesets: Tileset[]
  objectTypes: ObjectType[]
  sprite: SpriteDefinition
  spriteImageSrc: string
  spawnPoint: { x: number; y: number }
  playerConfig: PlayerConfig
  paused: boolean
  onClose: () => void
}

function computeScale(): number {
  return Math.max(1, Math.floor(Math.min(window.innerWidth / 160, (window.innerHeight - 32) / 144)))
}

class ImageLoadError extends Error {}

/** `name` says in the error message which image is missing. */
function loadImage(src: string, name: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new ImageLoadError(`The image of "${name}" could not be loaded.`))
    img.src = src
  })
}

export function GameOverlay(props: GameOverlayProps) {
  const { map, events, tilesets, objectTypes, sprite, spriteImageSrc, spawnPoint, playerConfig, paused, onClose } = props

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<GameEngine | null>(null)
  const pausedRef = useRef(paused)
  const authToken = useAppSelector(selectAuthToken)
  const [scale, setScale] = useState(computeScale)
  const [failure, setFailure] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [mapName, setMapName] = useState(map.name)

  const retry = () => {
    setFailure(null)
    setAttempt((current) => current + 1)
  }

  useEffect(() => {
    const handleResize = () => setScale(computeScale())
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  useEffect(() => {
    let cancelled = false
    let engine: GameEngine | null = null

    const run = async () => {
      // Load sprite sheet and apply background color removal
      const spriteImg = await loadImage(spriteImageSrc, sprite.name)
      const processedSprite = document.createElement('canvas')
      processedSprite.width = spriteImg.naturalWidth
      processedSprite.height = spriteImg.naturalHeight
      const spriteCtx = processedSprite.getContext('2d')!
      spriteCtx.drawImage(spriteImg, 0, 0)
      if (sprite.blockedColors.length > 0) {
        applyColorRemoval(spriteCtx, processedSprite.width, processedSprite.height, sprite.blockedColors)
      }

      // Load each individual environment tile image by tileset+index.
      const tileImages: TileImageMap = new Map()
      await Promise.all(
        tilesets.flatMap((tileset) => {
          if (tileset.tileMap && Object.keys(tileset.tileMap).length > 0) {
            return [loadImage(tileset.imageUrl, tileset.name).then((image) => {
              for (const key of Object.keys(tileset.tileMap ?? {})) {
                const [col, row] = key.split(',').map(Number)
                const tileIndex = row * tileset.columns + col
                const canvas = document.createElement('canvas')
                canvas.width = tileset.tileWidth
                canvas.height = tileset.tileHeight
                const ctx = canvas.getContext('2d')
                const source = { x: col * tileset.tileWidth, y: row * tileset.tileHeight, width: tileset.tileWidth, height: tileset.tileHeight }
                if (ctx) drawFilteredTile(ctx, image, source, tileset.tileMap?.[key])
                const assetKey = tileAssetKey(tileset.id, tileIndex)
                if (assetKey) tileImages.set(assetKey, canvas)
              }
            })]
          }
          return tileset.tiles.map(async (tile) => {
            const key = tileAssetKey(tileset.id, tile.index)
            if (!key) return
            // The game also works without a single tile, which is then not drawn.
            const img = await loadImage(tile.imageUrl, tileset.name).catch(() => null)
            if (img) tileImages.set(key, img)
          })
        }),
      )

      if (cancelled || !canvasRef.current) return

      // Use the tileset's tile dimensions for the engine — the extracted tile
      // images are authoritative over whatever tileWidth/tileHeight the map
      // was created with (they may differ if the map default was 16 but the
      // tileset uses 32×32 tiles).
      const primaryTileset = tilesets[0]
      const engineMap = primaryTileset && (primaryTileset.tileWidth !== map.tileWidth || primaryTileset.tileHeight !== map.tileHeight)
        ? { ...map, tileWidth: primaryTileset.tileWidth, tileHeight: primaryTileset.tileHeight }
        : map

      const tileHitboxMap = buildTileHitboxMap(tilesets)

      engine = new GameEngine(
        canvasRef.current,
        engineMap,
        events,
        { tilesets, objectTypes: resolveObjectTypeSolidity(objectTypes, tilesets), tileImages, tileHitboxes: tileHitboxMap },
        { authToken, onMapChange: (nextMap) => setMapName(nextMap.name) },
        sprite,
        processedSprite,
        spawnPoint,
        playerConfig,
      )
      engineRef.current = engine
      engine.start()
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
      engine?.stop()
      engineRef.current = null
    }
    // Props are captured at mount time or on a retry — engine is not rebuilt on prop changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt])

  useEffect(() => {
    pausedRef.current = paused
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
        zIndex: 9999,
        background: '#000',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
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
        <span>{mapName}</span>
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
        ) : <canvas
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
        />}
      </div>
    </div>
  )
}
