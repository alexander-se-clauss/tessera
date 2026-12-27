import type { Rect } from '../../model/itemActions'
import { objectIsSolid } from '../../model/objectSolidity'
import type { Facing } from '../../model/spriteActions'
import type { MapObject } from '../../model/types'
import type { CollisionMap } from './CollisionMap'
import { isPresent, objectSpan, type ObjectTypes, typeOfObject } from './mapObjects'
import type { LoadedMap } from './types'

export type Point = { x: number; y: number }

export type ReachSource = {
  /** The object that acts, or null for the player. */
  id: string | null
  /** The collision box. The reach starts at its front edge. */
  box: Rect
  /** Where the actor stands. It can be smaller than the box, so that the box overlaps a wall. */
  ground: Rect
  facing: Facing
}

/** Something that moves by pixels, for example an enemy. */
export type ReachableActor = { readonly collisionBox: Rect }

export type ReachWorld<Target extends ReachableActor = ReachableActor> = {
  map: Pick<LoadedMap, 'width' | 'height' | 'tileWidth' | 'tileHeight' | 'objects'>
  objectTypes: ObjectTypes
  collision: CollisionMap
  /** They can be reached, but cover nothing. */
  actors?: readonly Target[]
}

type ReachedObject = {
  target: MapObject
  /** Where the area meets the object first, in world pixels. */
  point: Point
  /** Whether the object blocks what is behind it. */
  isSolid: boolean
}

export type Reach<Target extends ReachableActor = ReachableActor> = {
  /** The nearest object is the first one. */
  objects: ReachedObject[]
  /** The nearest actor is the first one. */
  actors: Array<{ target: Target; point: Point }>
  /** Where the area meets solid terrain first, or null. */
  terrain: Point | null
  /** The parts of the area that are free, and those that are behind something solid. */
  open: Rect[]
  covered: Rect[]
}

/** A rectangle as seen by the source: `near` and `far` from its front edge, `low` and `high` across. */
type Span = { near: number; far: number; low: number; high: number }
type Obstacle = { span: Span; object: MapObject | null }
type Touch = { along: number; low: number; high: number }

/**
 * What an active area reaches. It is cut into strips along the facing. Each one ends at the first solid terrain or object
 * between the source and its end, so a wall also covers an area that starts behind it. An object that starts where a strip
 * ends is still reached: the solid object itself, or a switch in the cell of a wall.
 * If the box of the source overlaps a wall that is in front of its ground, the wall covers everything behind it.
 * Collision decides only what covers. All present objects count as reached, whatever they do in response.
 */
export function resolveReach<Target extends ReachableActor>(source: ReachSource, area: Rect, world: ReachWorld<Target>): Reach<Target> {
  const { map } = world
  const result: Reach<Target> = { objects: [], actors: [], terrain: null, open: [], covered: [] }
  const visible = intersection(area, { x: 0, y: 0, width: map.width * map.tileWidth, height: map.height * map.tileHeight })
  if (!visible) return result

  const view = viewOf(source)
  const reach = view.toSpan(visible)
  /** The front edge of the ground. It is 0 or behind the front edge of the box. */
  const start = Math.min(view.toSpan(source.ground).far, 0)
  const crossesReach = ({ span }: { span: Span }) => span.near < reach.far && span.low < reach.high && span.high > reach.low
  const objects = presentObjects(source, world).map((object) => ({ ...object, span: view.toSpan(object.rect) })).filter(crossesReach)
  const actors = (world.actors ?? []).map((actor) => ({ actor, span: view.toSpan(actor.collisionBox) })).filter(crossesReach)
  const obstacles: Obstacle[] = [
    ...solidTiles(view.toRect({ ...reach, near: Math.min(reach.near, start) }), world).map((rect) => ({ rect, object: null })),
    ...objects.filter(({ isSolid }) => isSolid),
  ].filter(({ rect }) => !overlapsSource(rect, source.ground))
    .map(({ rect, object }) => ({ object, span: view.toSpan(rect) }))
    .filter((obstacle) => crossesReach(obstacle) && obstacle.span.far > start)

  const touches = new Map<MapObject | Target | null, Touch>()
  const touch = (object: MapObject | Target | null, span: Span, low: number, high: number) => {
    const along = Math.max(span.near, reach.near)
    const known = touches.get(object)
    if (!known || along < known.along) touches.set(object, { along, low, high })
    else if (along === known.along) known.high = high
  }
  const open: Span[] = []
  const covered: Span[] = []

  const cuts = [...obstacles, ...objects, ...actors].flatMap(({ span }) => [span.low, span.high]).filter((cut) => cut > reach.low && cut < reach.high)
  const edges = [...new Set([reach.low, ...cuts, reach.high])].sort((a, b) => a - b)
  for (let index = 0; index + 1 < edges.length; index += 1) {
    const [low, high] = [edges[index], edges[index + 1]]
    const isInStrip = ({ span }: { span: Span }) => span.low < high && span.high > low
    const inStrip = obstacles.filter(isInStrip)
    const end = Math.min(...inStrip.map(({ span }) => Math.max(span.near, 0)))
    const isTouched = ({ span }: { span: Span }) => span.far > reach.near && Math.max(span.near, 0) <= end

    for (const { object, span } of objects.filter(isInStrip).filter(isTouched)) touch(object, span, low, high)
    for (const { actor, span } of actors.filter(isInStrip).filter(isTouched)) touch(actor, span, low, high)
    for (const { span } of inStrip.filter(({ object }) => !object).filter(isTouched)) touch(null, span, low, high)
    const border = Math.min(Math.max(end, reach.near), reach.far)
    addStrip(open, { near: reach.near, far: border, low, high })
    addStrip(covered, { near: border, far: reach.far, low, high })
  }

  const center = view.center
  const placeOf = (target: MapObject | Target) => {
    const found = touches.get(target)
    return found ? [{ along: Math.max(found.along, 0), across: (found.low + found.high) / 2, point: view.toPoint(found) }] : []
  }
  type Place = { along: number; across: number }
  // Sorting keeps the order on the map for targets at the same place.
  const byDistance = (a: Place, b: Place) => a.along - b.along || Math.abs(a.across - center) - Math.abs(b.across - center)
  const reached = objects.flatMap(({ object, isSolid }) => placeOf(object).map((place) => ({ ...place, target: object, isSolid }))).sort(byDistance)
  const reachedActors = actors.flatMap(({ actor }) => placeOf(actor).map((place) => ({ ...place, target: actor }))).sort(byDistance)
  const terrain = touches.get(null)
  return {
    objects: reached.map(({ target, isSolid, point }) => ({ target, isSolid, point })),
    actors: reachedActors.map(({ target, point }) => ({ target, point })),
    terrain: terrain ? view.toPoint(terrain) : null,
    open: open.map(view.toRect),
    covered: covered.map(view.toRect),
  }
}

function viewOf({ box, facing }: ReachSource) {
  const isHorizontal = facing === 'left' || facing === 'right'
  const sign = facing === 'right' || facing === 'down' ? 1 : -1
  const front = isHorizontal ? (sign > 0 ? box.x + box.width : box.x) : (sign > 0 ? box.y + box.height : box.y)
  return {
    center: isHorizontal ? box.y + box.height / 2 : box.x + box.width / 2,
    toSpan({ x, y, width, height }: Rect): Span {
      const [start, length, low, size] = isHorizontal ? [x, width, y, height] : [y, height, x, width]
      const near = sign > 0 ? start - front : front - start - length
      return { near, far: near + length, low, high: low + size }
    },
    toRect({ near, far, low, high }: Span): Rect {
      const start = sign > 0 ? front + near : front - far
      return isHorizontal ? { x: start, y: low, width: far - near, height: high - low } : { x: low, y: start, width: high - low, height: far - near }
    },
    toPoint({ along, low, high }: Touch): Point {
      const position = front + sign * along
      return isHorizontal ? { x: position, y: (low + high) / 2 } : { x: (low + high) / 2, y: position }
    },
  }
}

/** The objects that an item can reach, with their bounds in world pixels. */
export function presentObjects(source: Pick<ReachSource, 'id'>, { map, objectTypes }: Pick<ReachWorld, 'map' | 'objectTypes'>) {
  return (map.objects ?? []).flatMap((object) => {
    const objectType = typeOfObject(object, objectTypes)
    if (!objectType || object.id === source.id || !isPresent(object, objectTypes)) return []
    const span = objectSpan(objectType)
    const rect = { x: object.x * map.tileWidth, y: object.y * map.tileHeight, width: span.x * map.tileWidth, height: span.y * map.tileHeight }
    return [{ object, rect, isSolid: objectIsSolid(object, objectType), reacts: (objectType.config.contactReactions?.responses.length ?? 0) > 0 }]
  })
}

function solidTiles(within: Rect, { map, collision }: ReachWorld): Rect[] {
  const { tileWidth, tileHeight } = map
  const rects: Rect[] = []
  for (let y = Math.floor(within.y / tileHeight); y < Math.ceil((within.y + within.height) / tileHeight); y += 1) {
    for (let x = Math.floor(within.x / tileWidth); x < Math.ceil((within.x + within.width) / tileWidth); x += 1) {
      const hitbox = collision.isOutOfBounds(x, y) ? null : collision.getTerrain(x, y)
      if (hitbox) rects.push({ x: x * tileWidth + hitbox.offsetX, y: y * tileHeight + hitbox.offsetY, width: hitbox.width, height: hitbox.height })
    }
  }
  return rects
}

/**
 * Something can become solid where the source stands. It does not cover anything until the source has left it.
 * Uses the last pixel of the ground like the movement (`Actor`). A box between two pixels can reach a little into a wall.
 */
function overlapsSource(rect: Rect, ground: Rect): boolean {
  return ground.x < rect.x + rect.width && ground.x + ground.width - 1 >= rect.x && ground.y < rect.y + rect.height && ground.y + ground.height - 1 >= rect.y
}

function intersection(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  const width = Math.min(a.x + a.width, b.x + b.width) - x
  const height = Math.min(a.y + a.height, b.y + b.height) - y
  return width > 0 && height > 0 ? { x, y, width, height } : null
}

/** Continues the last strip if it has the same ends. */
function addStrip(strips: Span[], strip: Span) {
  if (strip.far <= strip.near) return
  const last = strips.at(-1)
  if (last && last.high === strip.low && last.near === strip.near && last.far === strip.far) last.high = strip.high
  else strips.push(strip)
}
