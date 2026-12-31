package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.UUID;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tessera.tile.backend.editor.tileset.TilesetService;
import tessera.tile.backend.editor.EditorDtos.*;
import tessera.tile.backend.editor.MapDtos.*;
import tessera.tile.backend.editor.model.*;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetRequest;

/** Stores NPCs with their maps on PostgreSQL. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password=",
        "asset.storage.base-path=target/test-assets"
})
class NpcsPostgresTest {
    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired private TilesetService tilesets;
    @Autowired private MapService maps;
    @Autowired private JdbcTemplate jdbc;

    private long projectId;
    private long otherProjectId;
    private long spriteId;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @BeforeEach
    void setUp() {
        jdbc.update("TRUNCATE user_account CASCADE");
        long userId = insert("INSERT INTO user_account (username, password_hash, role) VALUES ('alex', '-', 'USER') RETURNING id");
        projectId = insert("INSERT INTO project (owner_id, name) VALUES (?, 'Project') RETURNING id", userId);
        otherProjectId = insert("INSERT INTO project (owner_id, name) VALUES (?, 'Other') RETURNING id", userId);
        spriteId = createTileset(projectId, AssetType.CHARACTER);
    }

    @Test
    void storesIndependentNpcsWithTheSameSprite() {
        var town = createMap("Town");
        assertThat(town.npcs()).isEmpty();
        var left = npc(1, 2, Facing.LEFT);
        var up = npc(4, 3, Facing.UP);
        var saved = save(town, List.of(left, up));
        assertThat(maps.getMap(town.id(), "alex").npcs()).containsExactly(left, up);
        assertThat(jdbc.queryForObject("SELECT npcs -> 0 ->> 'facing' FROM game_map", String.class)).isEqualTo("left");

        var turned = new PlacedNpcData(left.id(), spriteId, 2, 2, Facing.RIGHT, null);
        save(saved, List.of(turned, up));
        assertThat(maps.getMap(town.id(), "alex").npcs()).containsExactly(turned, up);
    }

    @Test
    void aStoredNpcWithoutDirectionLooksDown() {
        var town = save(createMap("Town"), List.of(npc(1, 2, Facing.LEFT)));
        jdbc.update("UPDATE game_map SET npcs = jsonb_build_array((npcs -> 0) - 'facing')");
        assertThat(maps.getMap(town.id(), "alex").npcs()).extracting(PlacedNpcData::facing).containsExactly(Facing.DOWN);
    }

    @Test
    void aRejectedSaveChangesNothing() {
        var guard = npc(1, 2, Facing.LEFT);
        var town = save(createMap("Town"), List.of(guard));
        var before = jdbc.queryForMap("SELECT * FROM game_map");

        for (long invalid : new long[] {
                createTileset(otherProjectId, AssetType.CHARACTER), createTileset(projectId, AssetType.ENVIRONMENT), 999_999}) {
            assertThatIllegalArgumentException().isThrownBy(() ->
                    save(town, List.of(guard, new PlacedNpcData(UUID.randomUUID(), invalid, 0, 0, Facing.DOWN, null))));
        }
        assertThatIllegalArgumentException().isThrownBy(() -> save(town, List.of(guard, npc(5, 0, Facing.DOWN))));
        assertThatIllegalArgumentException().isThrownBy(() -> save(town, List.of(guard, guard)));
        assertThat(jdbc.queryForMap("SELECT * FROM game_map")).isEqualTo(before);
    }

    @Test
    void savingNpcsKeepsTheEventInTheirCell() {
        var town = createMap("Town");
        jdbc.update("""
                INSERT INTO map_event (map_id, name, x, y, type, properties)
                VALUES (?, 'Guard', 1, 2, 'TRIGGER', '{"interaction": {"type": "trigger", "triggerId": "gate"}}')
                """, town.id());
        var before = jdbc.queryForMap("SELECT * FROM map_event");
        save(save(town, List.of(npc(1, 2, Facing.LEFT))), List.of());
        assertThat(jdbc.queryForMap("SELECT * FROM map_event")).isEqualTo(before);
    }

    @Test
    void anNpcSaysAMessageOfItsMap() {
        var town = createMap("Town");
        var cave = createMap("Cave");
        long message = createEvent(town.id(), "MESSAGE");
        var guard = new PlacedNpcData(UUID.randomUUID(), spriteId, 1, 2, Facing.LEFT, message);
        var saved = save(town, List.of(guard));
        assertThat(maps.getMap(town.id(), "alex").npcs()).containsExactly(guard);

        for (long invalid : new long[] {createEvent(town.id(), "CHECKPOINT"), createEvent(cave.id(), "MESSAGE")}) {
            assertThatIllegalArgumentException().isThrownBy(() ->
                    save(saved, List.of(new PlacedNpcData(guard.id(), spriteId, 1, 2, Facing.LEFT, invalid))));
        }
        assertThat(maps.getMap(town.id(), "alex").npcs()).containsExactly(guard);

        save(saved, List.of());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM map_event WHERE id = ?", Long.class, message)).isEqualTo(1);
    }

    @Test
    void aMapWithADeletedMessageCanStillBeSaved() {
        var town = createMap("Town");
        long message = createEvent(town.id(), "MESSAGE");
        var guard = new PlacedNpcData(UUID.randomUUID(), spriteId, 1, 2, Facing.LEFT, message);
        var saved = save(town, List.of(guard));
        jdbc.update("DELETE FROM map_event WHERE id = ?", message);
        var moved = new PlacedNpcData(guard.id(), spriteId, 2, 2, Facing.LEFT, message);
        assertThat(save(saved, List.of(moved)).npcs()).containsExactly(moved);
    }

    @Test
    void spritesOfNpcsCannotBeDeleted() {
        long unused = createTileset(projectId, AssetType.CHARACTER);
        var town = save(createMap("Town"), List.of(npc(1, 2, Facing.DOWN), npc(2, 2, Facing.UP)));
        var cave = save(createMap("Cave"), List.of(npc(0, 0, Facing.DOWN)));
        createMap("Empty");
        tilesets.deleteTileset(unused, "alex");

        assertConflict(() -> tilesets.deleteTileset(spriteId, "alex"), "Sprite \"Sprite\" is still used by NPCs on these maps: Cave, Town.");
        save(cave, List.of());
        town = save(town, List.of(town.npcs().getFirst()));
        assertConflict(() -> tilesets.deleteTileset(spriteId, "alex"), "maps: Town.");
        save(town, List.of());
        tilesets.deleteTileset(spriteId, "alex");
        assertThat(tilesets.listTilesets(projectId, "alex")).isEmpty();
    }

    // ── Helpers ─────────────────────────────────────────────────────────────

    private static void assertConflict(ThrowingCallable action, String reason) {
        assertThatThrownBy(action).isInstanceOfSatisfying(ResponseStatusException.class, error -> {
            assertThat(error.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(error.getReason()).contains(reason);
        });
    }

    private PlacedNpcData npc(int x, int y, Facing facing) {
        return new PlacedNpcData(UUID.randomUUID(), spriteId, x, y, facing, null);
    }

    private long createTileset(long project, AssetType type) {
        return tilesets.createTileset(project, "alex", new TilesetRequest(
                "Sprite", "data:image/png;base64,AA==", type, null, null, null, null, null, null, null, null)).id();
    }

    private long createEvent(long mapId, String type) {
        return insert("INSERT INTO map_event (map_id, name, x, y, type, properties) VALUES (?, 'Event', 0, 0, ?, '{}') RETURNING id", mapId, type);
    }

    private MapResponse createMap(String name) {
        return maps.createMap(projectId, "alex", new MapCreateRequest(name, 5, 4, 16, 16, null, null, null));
    }

    private MapResponse save(MapResponse map, List<PlacedNpcData> npcs) {
        return maps.updateMap(map.id(), "alex", new MapUpdateRequest(
                map.name(), map.width(), map.height(), map.tileWidth(), map.tileHeight(),
                map.layers().stream().map(layer -> new LayerRequest(layer.id(), layer.name(), layer.type(),
                        layer.visible(), layer.locked(), layer.order(), List.<TileCellRequest>of())).toList(),
                List.of(), List.of(),
                npcs.stream().map(npc -> new PlacedNpcRequest(npc.id(), npc.spriteId(), npc.x(), npc.y(), npc.facing(), npc.messageId())).toList(),
                List.of(), null, map.version()));
    }

    private long insert(String sql, Object... values) {
        return jdbc.queryForObject(sql, Long.class, values);
    }
}
