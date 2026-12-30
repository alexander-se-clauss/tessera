import { describe, expect, it } from 'vitest'
import type { ExtractedTile, Tileset } from '../../../model/types'
import {
  appendTileToGroup,
  assignTilesToGroup,
  createGroupDraft,
  duplicateTileToGroup,
  groupDraftsToServerGroups,
  moveItemInGroup,
  moveTileToGroup,
  removeTile,
  removeTileFromGroupDraft,
  restoreTile,
  tilesetKind,
  updateGroupDimension,
  updateGroupTileType,
} from '../groupEdits'
import { tileOverridesOf } from '../tileOverrideEdits'
import type { GroupDraft } from '../types'

/** A group whose rows contain tile ids; 0 is an empty cell. */
function group(id: string, rows: number[][], metadata: Record<string, unknown> = {}): GroupDraft {
  return {
    id,
    name: id,
    type: 'environment',
    tileRefs: rows.flatMap((row, y) => row.flatMap((tileId, x) => (tileId ? [{ tileId, x, y }] : []))),
    metadata: { width: rows[0]?.length ?? 1, height: Math.max(1, rows.length), ...metadata },
  }
}

function layout({ tileRefs, metadata }: GroupDraft) {
  return { size: `${metadata.width}x${metadata.height}`, tiles: tileRefs.map((ref) => `${ref.tileId}@${ref.x},${ref.y}${ref.unplaced ? ' unplaced' : ''}`) }
}

function tileset(overrides: Partial<Tileset> = {}): Tileset {
  return {
    id: 1, projectId: 1, name: 'Test', imageUrl: 'sheet.png', assetType: 'environment', tileWidth: 16, tileHeight: 16,
    columns: 4, rows: 4, margin: 0, spacing: 0, sourceImportId: null, tiles: [], groups: [], createdAt: '', updatedAt: '',
    ...overrides,
  }
}

const other = group('other', [[9]])

describe('createGroupDraft', () => {
  it.each([
    ['floor', false, 'none'],
    ['water', false, 'none'],
    ['wall', true, 'solid'],
    ['object', true, 'solid'],
  ] as const)('creates an empty %s group', (tileType, solid, defaultCollision) => {
    expect(createGroupDraft('a', 'Ground', tileType, 3, 2)).toEqual({
      id: 'a', name: 'Ground', type: 'environment', tileRefs: [],
      metadata: { width: 3, height: 2, tileType, solid, defaultCollision, collisionBehavior: 'group' },
    })
  })

  it('has at least one cell', () => {
    expect(createGroupDraft('a', 'Ground', 'floor', 0, -1).metadata).toMatchObject({ width: 1, height: 1 })
  })
})

describe('appendTileToGroup', () => {
  it('adds the first tile to an empty group', () => {
    expect(layout(appendTileToGroup(group('a', []), 1))).toEqual({ size: '1x1', tiles: ['1@0,0'] })
  })

  it('adds a row when the group is full', () => {
    expect(layout(appendTileToGroup(group('a', [[1, 2]]), 3))).toEqual({ size: '2x2', tiles: ['1@0,0', '2@1,0', '3@0,1'] })
  })

  it('changes nothing when the group already has the tile', () => {
    const before = group('a', [[1, 2]])
    expect(appendTileToGroup(before, 2, { solid: true })).toBe(before)
  })

  it('copies the settings', () => {
    const settings = { blockedColors: ['#ff0000'] }
    const overrides = appendTileToGroup(group('a', []), 1, settings).metadata.tileOverrides as Record<string, typeof settings>
    expect(overrides['1']).toEqual(settings)
    expect(overrides['1'].blockedColors).not.toBe(settings.blockedColors)
  })

  it('fills the first available cell without moving existing tiles', () => {
    expect(layout(appendTileToGroup(group('a', [[1, 0, 2]]), 3)).tiles).toEqual(['1@0,0', '2@2,0', '3@1,0'])
  })
})

describe('removing tiles', () => {
  it('leaves the cell empty and keeps the size', () => {
    expect(layout(removeTileFromGroupDraft(group('a', [[1, 2], [3, 0]]), 1))).toEqual({ size: '2x2', tiles: ['2@1,0', '3@0,1'] })
    expect(layout(removeTileFromGroupDraft(group('a', [[1, 0], [0, 0]]), 1))).toEqual({ size: '2x2', tiles: [] })
  })

  it('removes the settings of the tile', () => {
    const before = group('a', [[1, 2]], { tileOverrides: { 1: { solid: true }, 2: { solid: false } } })
    expect(removeTileFromGroupDraft(before, 1).metadata.tileOverrides).toEqual({ 2: { solid: false } })
  })

  it('removes the tile only from the given group', () => {
    const next = removeTile([group('a', [[1, 2]]), group('b', [[1]])], 'a', 1)
    expect(next.map(layout)).toEqual([{ size: '2x1', tiles: ['2@1,0'] }, { size: '1x1', tiles: ['1@0,0'] }])
  })

  it('puts a tile back to its cell with its settings, or to the next free one', () => {
    const before = group('a', [[1, 2]], { tileOverrides: { 1: { solid: true } } })
    const [removed] = removeTile([before], 'a', 1)
    expect(restoreTile([removed], before, 1).map(layout)).toEqual([{ size: '2x1', tiles: ['2@1,0', '1@0,0'] }])
    expect(tileOverridesOf(restoreTile([removed], before, 1)[0])).toEqual({ 1: { solid: true } })
    const [moved] = moveItemInGroup([removed], 'a', { tileId: 2, x: 1, y: 0 }, { tileId: null, x: 0, y: 0 })
    expect(restoreTile([moved], before, 1).map(layout)).toEqual([{ size: '2x1', tiles: ['2@0,0', '1@1,0'] }])
  })
})

describe('moving and duplicating tiles', () => {
  const source = group('a', [[1, 2]], { tileOverrides: { 1: { solid: true } } })

  it.each([moveTileToGroup, duplicateTileToGroup])('%s grows a full group by one row', (insert) => {
    const [, to] = insert([source, group('b', [[3, 4]])], 1, 'a', 'b')
    expect(layout(to)).toEqual({ size: '2x2', tiles: ['3@0,0', '4@1,0', '1@0,1'] })
  })

  it('moves a tile with its settings to an empty group', () => {
    const [from, to, untouched] = moveTileToGroup([source, group('b', []), other], 1, 'a', 'b')
    expect([layout(from), layout(to)]).toEqual([{ size: '2x1', tiles: ['2@1,0'] }, { size: '1x1', tiles: ['1@0,0'] }])
    expect([from.metadata.tileOverrides, to.metadata.tileOverrides]).toEqual([{}, { 1: { solid: true } }])
    expect(untouched).toBe(other)
  })

  it('duplicates a tile with its settings', () => {
    const [from, to] = duplicateTileToGroup([source, group('b', [[3]])], 1, 'a', 'b')
    expect(from).toBe(source)
    expect(layout(to)).toEqual({ size: '1x2', tiles: ['3@0,0', '1@0,1'] })
    expect(to.metadata.tileOverrides).toEqual({ 1: { solid: true } })
  })

  it('moves a tile without settings when the source group does not exist', () => {
    const [to] = moveTileToGroup([group('b', [])], 1, 'missing', 'b')
    expect(layout(to).tiles).toEqual(['1@0,0'])
    expect(to.metadata.tileOverrides).toEqual({})
  })

  it('swaps two tiles only in the given group', () => {
    const [next, untouched] = moveItemInGroup([source, other], 'a', { tileId: 1, x: 0, y: 0 }, { tileId: 2, x: 1, y: 0 })
    expect(layout(next).tiles).toEqual(['1@1,0', '2@0,0'])
    expect(untouched).toBe(other)
  })
})

it('ignores unplaced tiles when a tile is added to the first free cell', () => {
  const [small] = updateGroupDimension([group('a', [[1, 2]])], 'a', 'width', 1)
  expect(layout(appendTileToGroup(small, 3))).toEqual({ size: '1x2', tiles: ['1@0,0', '2@1,0 unplaced', '3@0,1'] })
})

describe('assignTilesToGroup', () => {
  it('fills free cells and enlarges only the given group', () => {
    const [next, untouched] = assignTilesToGroup([group('a', [[1, 0]]), other], 'a', [2, 3])
    expect(layout(next)).toEqual({ size: '2x2', tiles: ['1@0,0', '2@1,0', '3@0,1'] })
    expect(untouched).toBe(other)
  })

  it.each([
    ['in a free place', [[1, 0, 0], [0, 0, 0]], [2, 3, 4, 5], 2, '3x2', ['1@0,0', '2@1,0', '3@2,0', '4@1,1', '5@2,1']],
    ['partly below the group', [[1, 1], [0, 0]], [2, 3, 4, 5], 2, '2x3', ['1@0,0', '1@1,0', '2@0,1', '3@1,1', '4@0,2', '5@1,2']],
    ['in a wider group', [[1]], [2, 3, 4], 3, '3x2', ['1@0,0', '2@0,1', '3@1,1', '4@2,1']],
    ['as a column', [[1, 0]], [2, 3], 1, '2x2', ['1@0,0', '2@1,0', '3@1,1']],
  ])('TESS-339: keeps the arrangement of a block %s', (_, rows, tileIds, columns, size, tiles) => {
    expect(layout(assignTilesToGroup([group('a', rows)], 'a', tileIds, columns)[0])).toEqual({ size, tiles })
  })
})

describe('updateGroupDimension', () => {
  it('changes the size of an empty group, which has at least one cell', () => {
    expect(layout(updateGroupDimension([group('a', [])], 'a', 'width', 4)[0])).toEqual({ size: '4x1', tiles: [] })
    expect(layout(updateGroupDimension([group('a', [])], 'a', 'height', 0)[0])).toEqual({ size: '1x1', tiles: [] })
  })

  it('keeps the cells of tiles outside, and restores them when the group is enlarged again', () => {
    const before = [group('a', [[1, 0, 2], [0, 3, 0]]), other]
    const small = updateGroupDimension(before, 'a', 'width', 1)
    expect(layout(small[0])).toEqual({ size: '1x2', tiles: ['1@0,0', '2@2,0 unplaced', '3@1,1 unplaced'] })
    expect(layout(updateGroupDimension(small, 'a', 'width', 2)[0]).tiles).toEqual(['1@0,0', '2@2,0 unplaced', '3@1,1'])
    expect(updateGroupDimension(small, 'a', 'width', 3)).toEqual(before)
  })

  it('leaves a tile unplaced whose cell has another tile now', () => {
    const [small] = updateGroupDimension([group('a', [[1, 2]])], 'a', 'width', 1)
    const [moved] = updateGroupDimension([{ ...small, tileRefs: [...small.tileRefs, { tileId: 3, x: 1, y: 0, unplaced: true }] }], 'a', 'width', 2)
    expect(layout(moved).tiles).toEqual(['1@0,0', '2@1,0', '3@1,0 unplaced'])
  })
})

describe('updateGroupTileType', () => {
  it('sets the collision that belongs to the tile type', () => {
    const [wall, untouched] = updateGroupTileType([group('a', []), other], 'a', 'wall')
    expect(wall.metadata).toMatchObject({ tileType: 'wall', solid: true, defaultCollision: 'solid' })
    expect(updateGroupTileType([wall], 'a', 'floor')[0].metadata).toMatchObject({ tileType: 'floor', solid: false, defaultCollision: 'none' })
    expect(untouched).toBe(other)
  })
})

describe('groupDraftsToServerGroups', () => {
  const tiles: ExtractedTile[] = [1, 2].map((id) => ({ id, index: id + 3, hash: `existing-${id}`, imageUrl: '', sourceOccurrences: [] }))

  it('sends slots, skips unknown tiles and removes offsets', () => {
    const [saved] = groupDraftsToServerGroups([group('a', [[1, 2, 7]], { tileType: 'wall', tileOverrides: { 1: { solid: true, sourceOffsetX: 4 } } })], tileset(), tiles)
    expect(saved).toMatchObject({ id: 'a', name: 'a', type: 'wall', orderIndex: 0, solid: true, tiles: ['0,1', '1,1'] })
    expect(saved.tileRefs).toHaveLength(2)
    expect(saved.metadata.tileOverrides).toEqual({ 1: { solid: true } })
  })

  it('leaves out tiles that are not uploaded yet, also as animation frames', () => {
    const pending: ExtractedTile = { id: 3, index: -1, hash: 'source-0-0-16-16', imageUrl: '', sourceOccurrences: [] }
    const frame = (tileId: number, tileIndex: number) => ({ tileId, tileIndex, x: 0, y: 0 })
    const tileOverrides = { 1: { animationFrames: [frame(1, 0), frame(2, -1), frame(3, -1)], animationFrameTileIds: [1, 2, 3] } }
    const [saved] = groupDraftsToServerGroups([group('a', [[1, 3]], { tileOverrides })], tileset(), [...tiles, pending])
    expect(saved).toMatchObject({ tiles: ['0,1'], tileRefs: [{ tileId: 1 }] })
    expect(saved.tileRefs).toHaveLength(1)
    expect(saved.metadata.tileOverrides).toEqual({ 1: { animationFrames: [frame(1, 4), frame(2, 5)], animationFrameTileIds: [1, 2] } })
  })

  it('sends an empty group as floor', () => {
    expect(groupDraftsToServerGroups([group('a', [])], tileset(), tiles)[0]).toMatchObject({ type: 'floor', solid: false, tileRefs: [], tiles: [] })
  })

  it('keeps the ID and the name of an object group', () => {
    const [saved] = groupDraftsToServerGroups([group('a', [[1]], { tileType: 'object' })], tileset(), tiles)
    expect(saved).toMatchObject({ id: 'a', name: 'a', type: 'object', solid: true })
  })

  it('keeps the groups of an object tileset', () => {
    const [saved] = groupDraftsToServerGroups([group('a', [[1]], { tileType: 'floor' })], tileset({ type: 'object' }), tiles)
    expect(saved).toMatchObject({ id: 'a', name: 'a', type: 'object' })
  })
})

describe('tilesetKind', () => {
  it('prefers the type over the metadata', () => {
    expect(tilesetKind(tileset())).toBe('background')
    expect(tilesetKind(tileset({ metadata: { type: 'object' } }))).toBe('object')
    expect(tilesetKind(tileset({ type: 'background', metadata: { type: 'object' } }))).toBe('background')
  })
})
