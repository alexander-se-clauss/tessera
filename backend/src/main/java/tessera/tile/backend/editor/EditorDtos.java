package tessera.tile.backend.editor;

import tessera.tile.backend.editor.model.EntryPointData;
import tessera.tile.backend.editor.model.PatrolAxis;
import tessera.tile.backend.editor.model.EnemyMovementType;
import tessera.tile.backend.editor.model.EnemyReaction;
import tessera.tile.backend.editor.model.EnemyReturn;
import tessera.tile.backend.editor.model.EnemyAttackData;
import tessera.tile.backend.editor.model.EnemyConfigData;
import tessera.tile.backend.editor.model.EquipmentData;
import tessera.tile.backend.editor.model.Facing;
import tessera.tile.backend.editor.model.HudSettingsData;
import tessera.tile.backend.editor.model.IconTileData;
import tessera.tile.backend.editor.model.AssetImportStatus;
import tessera.tile.backend.editor.model.AssetType;
import tessera.tile.backend.editor.model.MapEventType;
import tessera.tile.backend.editor.model.MapLayerData;
import tessera.tile.backend.editor.model.MapLayerType;
import tessera.tile.backend.editor.model.LoadoutData;
import tessera.tile.backend.editor.model.PhaseEditsData;
import tessera.tile.backend.editor.model.PlacedEnemyData;
import tessera.tile.backend.editor.model.PlacedNpcData;
import tessera.tile.backend.editor.model.PlayerConfigData;
import tessera.tile.backend.editor.model.SourceOccurrenceData;
import tessera.tile.backend.editor.model.SpawnPointData;
import tessera.tile.backend.editor.model.StoryData;
import tessera.tile.backend.editor.model.TileGroupCategory;
import tessera.tile.backend.editor.model.TileRefData;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class EditorDtos {

    private EditorDtos() {
    }

    public record SpawnPointRequest(
            @Min(value = 0, message = "Spawn point x must be at least 0.")
            int x,
            @Min(value = 0, message = "Spawn point y must be at least 0.")
            int y
    ) {
    }

    public record EntryPointRequest(
            @NotNull(message = "Entry point mapId is required.")
            Long mapId,
            @Min(value = 0, message = "Entry point x must be at least 0.")
            int x,
            @Min(value = 0, message = "Entry point y must be at least 0.")
            int y,
            Facing facing
    ) {
    }

    public record CollisionBoxRequest(
            @Min(value = 1, message = "Collision box width must be at least 1.")
            @Max(value = 256, message = "Collision box width must be at most 256.")
            int width,
            @Min(value = 1, message = "Collision box height must be at least 1.")
            @Max(value = 256, message = "Collision box height must be at most 256.")
            int height,
            @Min(value = 0, message = "Collision box offsetX must be at least 0.")
            @Max(value = 256, message = "Collision box offsetX must be at most 256.")
            int offsetX,
            @Min(value = 0, message = "Collision box offsetY must be at least 0.")
            @Max(value = 256, message = "Collision box offsetY must be at most 256.")
            int offsetY
    ) {
    }

    public record PlayerConfigRequest(
            @NotNull(message = "Player spriteId is required.")
            Long spriteId,
            @DecimalMin(value = "0.1", message = "Move speed must be at least 0.1.")
            @DecimalMax(value = "20.0", message = "Move speed must be at most 20.")
            double moveSpeed,
            /** Seconds per tile for all pushed blocks. Null means the default of the editor. */
            @DecimalMin(value = "0.05", message = "Push duration must be at least 0.05.")
            @DecimalMax(value = "2.0", message = "Push duration must be at most 2.")
            Double pushDuration,
            /** Seconds without further damage after a damage. Null means the default of the editor. */
            @DecimalMin(value = "0.2", message = "Invincible duration must be at least 0.2.")
            @DecimalMax(value = "5.0", message = "Invincible duration must be at most 5.")
            Double invincibleDuration,
            @Valid
            @NotNull(message = "Collision box is required.")
            CollisionBoxRequest collisionBox,
            /** The area around the feet that walls stop, with the limits of the collision box. Null means the default of the editor. */
            @Valid
            CollisionBoxRequest walkingArea,
            /** Null means that the player cannot swim without an item. */
            Boolean canSwim,
            /** Without it, the stored loadout is kept. */
            LoadoutData loadout
    ) {
    }

    /** Both parts refer to each other, so they are saved together. */
    public record PlayerSetupRequest(
            @Valid
            @NotNull(message = "Player configuration is required.")
            PlayerConfigRequest playerConfig,
            @NotNull(message = "Equipment is required.")
            EquipmentData equipment
    ) {
    }

    public record GroupNeighborCell(Long mapId, String mapName, int col, int row) {
    }

    public record GroupNeighborsResponse(
            GroupNeighborCell north,
            GroupNeighborCell south,
            GroupNeighborCell east,
            GroupNeighborCell west
    ) {
    }

    public record ProjectRequest(
            @NotBlank(message = "Project name is required.")
            @Size(max = 120, message = "Project name must be at most 120 characters.")
            String name,
            @Size(max = 2000, message = "Project description must be at most 2000 characters.")
            String description,
            @Valid
            EntryPointRequest entryPoint,
            @Valid
            PlayerConfigRequest playerConfig,
            // Accepted for older clients only. The group flag determines the response.
            Long overworldGroupId
    ) {
    }

    public record ProjectResponse(
            Long id,
            Long ownerId,
            String name,
            String description,
            EntryPointData entryPoint,
            PlayerConfigData playerConfig,
            EquipmentData equipment,
            /** Null for the built-in HUD. */
            HudSettingsData hudSettings,
            /** The sound of each cue that is set. */
            Map<String, String> sounds,
            StoryData story,
            Long overworldGroupId,
            Instant createdAt,
            Instant updatedAt
    ) {
    }

    public record MapGroupRequest(
            @NotBlank(message = "Group name is required.")
            @Size(max = 120, message = "Group name must be at most 120 characters.")
            String name,
            @NotBlank(message = "Group type is required.")
            String type,
            boolean isOverworld,
            @Min(value = 1, message = "minCols must be at least 1.")
            @Max(value = 64, message = "minCols must be at most 64.")
            Integer minCols,
            @Min(value = 1, message = "minRows must be at least 1.")
            @Max(value = 64, message = "minRows must be at most 64.")
            Integer minRows
    ) {
    }

    public record MapGroupResponse(
            Long id,
            Long projectId,
            String name,
            String type,
            boolean isOverworld,
            int minCols,
            int minRows,
            /** Null for the music of the project. */
            String music,
            Instant createdAt,
            Instant updatedAt
    ) {
    }

    /** Null inherits the music. For fights, "off" keeps what plays. */
    public record MusicRequest(String music) {
    }

    public record AssignMapToGroupRequest(
            Long mapGroupId,
            @Min(value = 0, message = "gridCol must be between 0 and 63.")
            @Max(value = 63, message = "gridCol must be between 0 and 63.")
            Integer gridCol,
            @Min(value = 0, message = "gridRow must be between 0 and 63.")
            @Max(value = 63, message = "gridRow must be between 0 and 63.")
            Integer gridRow
    ) {
        @AssertTrue(message = "Supply both gridCol and gridRow or neither.")
        public boolean isPositionComplete() {
            return (gridCol == null) == (gridRow == null);
        }
    }

    public record MapCreateRequest(
            @NotBlank(message = "Map name is required.")
            @Size(max = 120, message = "Map name must be at most 120 characters.")
            String name,
            @Min(value = 1, message = "Map width must be at least 1.")
            @Max(value = 512, message = "Map width must be at most 512.")
            Integer width,
            @Min(value = 1, message = "Map height must be at least 1.")
            @Max(value = 512, message = "Map height must be at most 512.")
            Integer height,
            @Min(value = 1, message = "Tile width must be at least 1.")
            @Max(value = 256, message = "Tile width must be at most 256.")
            Integer tileWidth,
            @Min(value = 1, message = "Tile height must be at least 1.")
            @Max(value = 256, message = "Tile height must be at most 256.")
            Integer tileHeight,
            List<@Valid LayerRequest> layers,
            List<@Valid MapObjectRequest> objects,
            Long mapGroupId
    ) {
    }

    public record MapUpdateRequest(
            @NotBlank(message = "Map name is required.")
            @Size(max = 120, message = "Map name must be at most 120 characters.")
            String name,
            @Min(value = 1, message = "Map width must be at least 1.")
            @Max(value = 512, message = "Map width must be at most 512.")
            int width,
            @Min(value = 1, message = "Map height must be at least 1.")
            @Max(value = 512, message = "Map height must be at most 512.")
            int height,
            @Min(value = 1, message = "Tile width must be at least 1.")
            @Max(value = 256, message = "Tile width must be at most 256.")
            int tileWidth,
            @Min(value = 1, message = "Tile height must be at least 1.")
            @Max(value = 256, message = "Tile height must be at most 256.")
            int tileHeight,
            @NotNull(message = "Map layers are required.")
            List<@Valid LayerRequest> layers,
            List<@Valid MapObjectRequest> objects,
            /** Without it, the stored enemies are kept. */
            List<@NotNull(message = "Enemies must not be empty.") @Valid PlacedEnemyRequest> enemies,
            /** Without it, the stored NPCs are kept. */
            List<@NotNull(message = "NPCs must not be empty.") @Valid PlacedNpcRequest> npcs,
            /** Without it, the stored changes of the story phases are kept. */
            List<PhaseEditsData> phases,
            @Valid
            SpawnPointRequest spawnPoint,
            @NotNull(message = "Map version is required.")
            Long version
    ) {
    }

    public record LayerRequest(
            Long id,
            @NotBlank(message = "Layer name is required.")
            @Size(max = 120, message = "Layer name must be at most 120 characters.")
            String name,
            @NotNull(message = "Layer type is required.")
            MapLayerType type,
            boolean visible,
            boolean locked,
            int order,
            List<@Valid TileCellRequest> tiles
    ) {
    }

    public record TileCellRequest(
            @Min(value = 0, message = "Tile x must be at least 0.")
            int x,
            @Min(value = 0, message = "Tile y must be at least 0.")
            int y,
            Long tilesetId,
            @Min(value = 0, message = "Tile index must be at least 0.")
            int tileIndex
    ) {
    }

    public record MapObjectRequest(
            UUID id,
            @NotNull(message = "Object type id is required.")
            UUID objectTypeId,
            @Min(value = 0, message = "Object x must be at least 0.")
            int x,
            @Min(value = 0, message = "Object y must be at least 0.")
            int y,
            Map<String, Object> properties
    ) {
    }

    public record PlacedEnemyRequest(
            UUID id,
            @NotNull(message = "Enemy type id is required.")
            UUID enemyTypeId,
            @Min(value = 0, message = "Enemy x must be at least 0.")
            int x,
            @Min(value = 0, message = "Enemy y must be at least 0.")
            int y,
            @NotNull(message = "Enemy direction is required.")
            Facing facing,
            @Size(max = 120, message = "Trigger ID must be at most 120 characters.")
            String triggerId,
            EnemyReturn returns,
            String music,
            /** Missing in older clients. */
            Boolean isBoss,
            /** Checked by {@link DropValidation}. Null to inherit the ones of the type. */
            Map<String, Object> drops
    ) {
    }

    public record PlacedNpcRequest(
            UUID id,
            @NotNull(message = "NPC sprite id is required.")
            Long spriteId,
            @Min(value = 0, message = "NPC x must be at least 0.")
            int x,
            @Min(value = 0, message = "NPC y must be at least 0.")
            int y,
            /** Down without it. */
            Facing facing,
            /** A Message event of the map. */
            Long messageId
    ) {
    }

    public record MapResponse(
            Long id,
            Long projectId,
            String name,
            int width,
            int height,
            int tileWidth,
            int tileHeight,
            List<MapLayerData> layers,
            List<tessera.tile.backend.editor.model.MapObjectData> objects,
            List<PlacedEnemyData> enemies,
            List<PlacedNpcData> npcs,
            /** What the named story phases change. The other lists are the phase "Standard". */
            List<PhaseEditsData> phases,
            SpawnPointData spawnPoint,
            Long mapGroupId,
            Integer gridCol,
            Integer gridRow,
            /** Null for the music of the group or the project. */
            String music,
            /** Of ordinary enemies. Null for the one of the project, "off" keeps the music of the map. */
            String fightMusic,
            long version,
            Instant createdAt,
            Instant updatedAt
    ) {
    }

    public record TilesetResponse(
            Long id,
            Long projectId,
            String name,
            String imageUrl,
            AssetType assetType,
            String type,
            int tileWidth,
            int tileHeight,
            int columns,
            int rows,
            int composedWidth,
            int composedHeight,
            int margin,
            int spacing,
            Long sourceImportId,
            Map<String, Object> metadata,
            Map<String, Object> tileMap,
            List<TilesetTileResponse> tiles,
            List<Map<String, Object>> groups,
            Instant createdAt,
            Instant updatedAt
    ) {
    }

    public record SourceImageResponse(Long id, String fileName, String imageUrl, int width, int height) {
    }

    public record TilesetTileResponse(
            Long id,
            Long extractedTileId,
            int index,
            String imageUrl,
            Map<String, Object> metadata
    ) {
    }

    public record TileGroupResponse(
            Long id,
            String name,
            AssetType type,
            TileGroupCategory category,
            List<TileRefData> tileRefs,
            Map<String, Object> metadata,
            int orderIndex
    ) {
    }

    public record ExtractedTileResponse(
            Long id,
            int index,
            String hash,
            String imageUrl,
            List<SourceOccurrenceData> sourceOccurrences
    ) {
    }

    public record AssetImportResponse(
            Long importId,
            Long projectId,
            String name,
            AssetType assetType,
            AssetImportStatus status,
            int tileWidth,
            int tileHeight,
            String sourceImageUrl,
            Map<String, Object> metadata,
            List<ExtractedTileResponse> tiles,
            List<TileGroupResponse> groups
    ) {
    }

    public record SaveTilesetRequest(
            @NotBlank(message = "Tileset name is required.")
            @Size(max = 120, message = "Tileset name must be at most 120 characters.")
            String tilesetName,
            List<@Valid SaveTileGroupRequest> groups,
            List<@Valid CharacterStateRequest> characterStates
    ) {
    }

    public record SaveTileGroupRequest(
            @NotBlank(message = "Group name is required.")
            @Size(max = 120, message = "Group name must be at most 120 characters.")
            String name,
            @NotNull(message = "Group type is required.")
            AssetType type,
            List<@Valid SaveTileRefRequest> tileRefs,
            Map<String, Object> metadata
    ) {
    }

    public record CharacterStateRequest(
            @NotBlank(message = "Character state name is required.")
            @Size(max = 120, message = "Character state name must be at most 120 characters.")
            String state,
            List<@Valid SaveTileRefRequest> tileRefs,
            Map<String, Object> metadata
    ) {
    }

    public record SaveTileRefRequest(
            @NotNull(message = "Tile id is required.")
            Long tileId,
            int x,
            int y
    ) {
    }

    public record EventRequest(
            @NotBlank(message = "Event name is required.")
            @Size(max = 120, message = "Event name must be at most 120 characters.")
            String name,
            @Min(value = 0, message = "Event x must be at least 0.")
            int x,
            @Min(value = 0, message = "Event y must be at least 0.")
            int y,
            @NotNull(message = "Event type is required.")
            MapEventType type,
            IconTileRequest iconTile,
            Map<String, Object> properties,
            UUID objectTypeId
    ) {
    }

    public record IconTileRequest(
            Long tilesetId,
            @Min(value = 0, message = "Icon tileIndex must be at least 0.")
            int tileIndex
    ) {
    }

    public record EventResponse(
            Long id,
            Long mapId,
            String name,
            int x,
            int y,
            MapEventType type,
            IconTileData iconTile,
            Map<String, Object> properties,
            UUID objectTypeId,
            Instant createdAt,
            Instant updatedAt
    ) {
    }

    public record ObjectTypeRequest(
            @NotBlank(message = "Object type name is required.")
            @Size(max = 120, message = "Object type name must be at most 120 characters.")
            String name,
            @NotBlank(message = "Object type category is required.")
            String category,
            @NotNull(message = "Tileset id is required.")
            Long tilesetId,
            @Min(value = 1) @Max(value = 16)
            Integer spanX,
            @Min(value = 1) @Max(value = 16)
            Integer spanY,
            Map<String, Object> config
    ) {
    }

    public record ObjectTypeResponse(
            UUID id,
            Long projectId,
            Long tilesetId,
            String name,
            String category,
            int spanX,
            int spanY,
            Map<String, Object> config,
            Instant createdAt,
            Instant updatedAt
    ) {
    }

    public record EnemyConfigRequest(
            @NotNull(message = "Move speed is required.")
            @DecimalMin(value = "0.1", message = "Move speed must be at least 0.1.")
            @DecimalMax(value = "20.0", message = "Move speed must be at most 20.")
            Double moveSpeed,
            @Valid
            @NotNull(message = "Collision box is required.")
            CollisionBoxRequest collisionBox,
            @Valid
            @NotNull(message = "Movement is required.")
            EnemyMovementRequest movement,
            /** In half hearts. */
            @NotNull(message = "Damage on touch is required.")
            @Min(value = 0, message = "Damage on touch must be at least 0.")
            @Max(value = 40, message = "Damage on touch must be at most 40.")
            Integer touchDamage,
            @NotNull(message = "Hit points are required.")
            @Min(value = 1, message = "Hit points must be at least 1.")
            @Max(value = 999, message = "Hit points must be at most 999.")
            Integer hitPoints,
            @NotNull(message = "Immune tags are required.")
            @Size(max = 50, message = "An enemy can be immune to at most 50 tags.")
            List<@NotBlank(message = "A contact tag must not be empty.") @Size(max = 120, message = "A contact tag must be at most 120 characters.") String> immuneTags,
            /** Null if the enemy does not notice the player. */
            @Valid
            EnemySensesRequest senses,
            /** Checked by {@link EnemyAttackValidation}. */
            @NotNull(message = "Attacks are required.")
            List<EnemyAttackData> attacks,
            /** Checked by {@link SoundReferences}. Null in older clients. */
            Map<String, String> sounds,
            /** Checked by {@link DropValidation}. Null in older clients. */
            Map<String, Object> drops
    ) {

        public EnemyConfigRequest(Double moveSpeed, CollisionBoxRequest collisionBox, EnemyMovementRequest movement, Integer touchDamage,
                Integer hitPoints, List<String> immuneTags, EnemySensesRequest senses, List<EnemyAttackData> attacks) {
            this(moveSpeed, collisionBox, movement, touchDamage, hitPoints, immuneTags, senses, attacks, null, null);
        }
    }

    public record EnemySensesRequest(
            @NotNull(message = "Range is required.")
            @Min(value = 1, message = "Range must be at least 1.")
            @Max(value = 20, message = "Range must be at most 20.")
            Integer range,
            @NotNull(message = "The range for giving up is required.")
            @Max(value = 20, message = "The range for giving up must be at most 20.")
            Integer giveUpRange,
            @NotNull(message = "Clear view is required.")
            Boolean needsClearView,
            @NotNull(message = "Reaction is required.")
            EnemyReaction reaction,
            @NotNull(message = "Speed while following is required.")
            @DecimalMin(value = "0.1", message = "Speed while following must be at least 0.1.")
            @DecimalMax(value = "20.0", message = "Speed while following must be at most 20.")
            Double followSpeed
    ) {
        @AssertTrue(message = "The range for giving up must not be smaller than the range.")
        public boolean isGiveUpRangeLargeEnough() {
            return range == null || giveUpRange == null || giveUpRange >= range;
        }
    }

    /** Values that do not belong to the type are ignored. */
    public record EnemyMovementRequest(
            @NotNull(message = "Movement type is required.")
            EnemyMovementType type,
            @Min(value = 1, message = "Wander radius must be at least 1.")
            @Max(value = 20, message = "Wander radius must be at most 20.")
            Integer radius,
            PatrolAxis axis,
            @Min(value = 1, message = "Patrol distance must be at least 1.")
            @Max(value = 20, message = "Patrol distance must be at most 20.")
            Integer distance
    ) {
        @AssertTrue(message = "Wandering needs a radius, and patrolling needs an axis and a distance.")
        public boolean isComplete() {
            return switch (type) {
                case WANDER -> radius != null;
                case PATROL -> axis != null && distance != null;
                case STAND -> true;
                case null -> true;
            };
        }
    }

    public record EnemyTypeRequest(
            @NotBlank(message = "Enemy type name is required.")
            @Size(max = 120, message = "Enemy type name must be at most 120 characters.")
            String name,
            @NotNull(message = "Sprite id is required.")
            Long spriteId,
            @Valid
            @NotNull(message = "Enemy configuration is required.")
            EnemyConfigRequest config
    ) {
    }

    public record EnemyTypeResponse(
            UUID id,
            Long projectId,
            Long spriteId,
            String name,
            EnemyConfigData config,
            Instant createdAt,
            Instant updatedAt
    ) {
    }

}
