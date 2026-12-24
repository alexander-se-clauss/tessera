import type { TileType } from '../../../model/types'
import { tileOverridesOf } from '../tileOverrideEdits'
import type { TileActions } from '../useTileActions'
import type { TilePicker } from '../useTilePicker'
import type { TilesetWorkspace } from '../useTilesetWorkspace'
import { RegionFields, UnknownSourceHint } from './RegionFields'
import { TileCollisionEditor, type TileTab } from './TileCollisionEditor'

/** All settings of the selected tile. */
export function TileInspector({ workspace, actions, picker, initialTab }: { workspace: TilesetWorkspace; actions: TileActions; picker: TilePicker; initialTab: TileTab }) {
  const { sourceImages, tileset, tiles } = workspace
  const { editedGroup: group, editedTileId: tileId } = picker
  if (!tileset) return null
  const override = group && tileId != null ? tileOverridesOf(group)[String(tileId)] ?? {} : {}
  const defaultCollision = String(group?.metadata.defaultCollision ?? ((group?.metadata.solid ?? false) ? 'solid' : 'none'))

  return (
    <TileCollisionEditor
      initialTab={initialTab}
      selectedTile={tiles.find((tile) => tile.id === tileId) ?? null}
      selectedTileId={tileId}
      allTiles={tiles}
      activeGroup={group}
      tileWidth={tileset.tileWidth}
      tileHeight={tileset.tileHeight}
      effectiveType={(override.tileType ?? group?.metadata.tileType ?? 'floor') as TileType}
      effectiveSolid={override.solid ?? defaultCollision === 'solid'}
      isPickingAnimationFrame={picker.kind === 'frame'}
      onToggleAnimationFramePick={picker.toggleFrame}
      renderRegion={(tile, ownerId = tile.id) => (tile.source ? (
        <RegionFields
          key={tile.id}
          tile={tile}
          image={sourceImages.find((image) => image.id === tile.source?.imageId)}
          onMove={(position) => actions.moveRegion(tile.id, ownerId, position)}
        />
      ) : <UnknownSourceHint />)}
      onUpdateTileOverride={actions.updateOverride}
      stateSpritePickerIdx={picker.stateIndex}
      onToggleStateSpritePick={picker.toggleState}
      onCancelPick={picker.finish}
    />
  )
}
