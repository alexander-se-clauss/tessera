package tessera.tile.backend.editor;

import tessera.tile.backend.editor.model.EnemyReturn;
import tessera.tile.backend.editor.model.Facing;
import tessera.tile.backend.editor.model.MapLayerData;
import tessera.tile.backend.editor.model.MapLayerType;
import tessera.tile.backend.editor.model.MapObjectData;
import tessera.tile.backend.editor.model.PhaseEditsData;
import tessera.tile.backend.editor.model.PlacedEnemyData;
import tessera.tile.backend.editor.model.PlacedNpcData;
import tessera.tile.backend.editor.model.SpawnPointData;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * The requests and the response of {@link MapController}, apart from those that map groups use too. The frontend has the
 * same types. After a change, update the files in {@code contracts/map} of the tests, which both sides are checked with.
 */
public final class MapDtos {

    private MapDtos() {
    }

    public record SpawnPointRequest(
            @Min(value = 0, message = "Spawn point x must be at least 0.")
            int x,
            @Min(value = 0, message = "Spawn point y must be at least 0.")
            int y
    ) {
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
            @NotNull(message = "Map objects are required.")
            List<@Valid MapObjectRequest> objects,
            @NotNull(message = "Map enemies are required.")
            List<@NotNull(message = "Enemies must not be empty.") @Valid PlacedEnemyRequest> enemies,
            @NotNull(message = "Map npcs are required.")
            List<@NotNull(message = "NPCs must not be empty.") @Valid PlacedNpcRequest> npcs,
            @NotNull(message = "Map phases are required.")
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
            @NotNull(message = "Enemy return setting is required.")
            EnemyReturn returns,
            String music,
            /** No boss without it. */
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
            List<MapObjectData> objects,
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
}
