package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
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

/** Keeps effect sprites apart from the player, NPCs and enemies on PostgreSQL. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password=",
        "asset.storage.base-path=target/test-assets"
})
class SpriteCategoriesPostgresTest {
    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired private TilesetService tilesets;
    @Autowired private MapService maps;
    @Autowired private EnemyTypeService types;
    @Autowired private ProjectService projects;
    @Autowired private JdbcTemplate jdbc;

    private long projectId;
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
        spriteId = createSprite(null);
    }

    @Test
    void onlyCharactersCanBeAssigned() {
        long effectId = createSprite("effect");
        String message = "\"Sprite\" is an effect sprite. Choose a character sprite.";
        var town = createMap("Town");
        assertThatIllegalArgumentException().isThrownBy(() -> save(town, List.of(npc(effectId)))).withMessage(message);
        assertThatIllegalArgumentException().isThrownBy(() -> types.createEnemyType(projectId, "alex", enemy(effectId))).withMessage(message);
        assertThatIllegalArgumentException().isThrownBy(() -> projects.updatePlayerConfig(projectId, "alex", player(effectId))).withMessage(message);

        long characterId = createSprite("character");
        save(town, List.of(npc(characterId)));
        types.createEnemyType(projectId, "alex", enemy(spriteId));
        projects.updatePlayerConfig(projectId, "alex", player(characterId));
    }

    @Test
    void aUsedCharacterCannotBecomeAnEffect() {
        var slime = types.createEnemyType(projectId, "alex", enemy(spriteId));
        var town = save(createMap("Town"), List.of(npc(spriteId)));
        projects.updatePlayerConfig(projectId, "alex", player(spriteId));
        assertConflict(() -> changeCategory("effect"), "Sprite \"Sprite\" is still used by the player.");
        // Without another category, nothing is checked.
        changeCategory(null);
        changeCategory("character");

        jdbc.update("UPDATE project SET player_config = NULL");
        assertConflict(() -> changeCategory("effect"), "these enemy types: Slime.");
        types.deleteEnemyType(slime.id(), "alex");
        assertConflict(() -> changeCategory("effect"), "NPCs on these maps: Town.");
        save(town, List.of());
        changeCategory("effect");
        assertThat(tilesets.getTileset(spriteId, "alex").metadata()).containsEntry("category", "effect");
        changeCategory(null);
    }

    @Test
    void rejectsAnUnknownCategory() {
        assertThatIllegalArgumentException().isThrownBy(() -> createSprite("item")).withMessage("Unknown sprite category: item");
    }

    // ── Helpers ─────────────────────────────────────────────────────────────

    private static void assertConflict(ThrowingCallable action, String reason) {
        assertThatThrownBy(action).isInstanceOfSatisfying(ResponseStatusException.class, error -> {
            assertThat(error.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(error.getReason()).contains(reason);
        });
    }

    private static PlacedNpcData npc(long sprite) {
        return new PlacedNpcData(UUID.randomUUID(), sprite, 1, 1, Facing.DOWN, null);
    }

    private static EnemyTypeRequest enemy(long sprite) {
        return new EnemyTypeRequest("Slime", sprite, new EnemyConfigRequest(2.5, new CollisionBoxRequest(12, 10, 2, 6),
                new EnemyMovementRequest(EnemyMovementType.STAND, null, null, null), 1, 3, List.of(), null, List.of(), Map.of(),
                Map.of("heart", 0, "rupee1", 0, "rupee5", 0, "rupee10", 0)));
    }

    private static PlayerConfigRequest player(long sprite) {
        return new PlayerConfigRequest(sprite, 4, 0.15, 0.8, new CollisionBoxRequest(8, 6, 1, 2), null, null, null);
    }

    private long createSprite(String category) {
        return tilesets.createTileset(projectId, "alex", request(category)).id();
    }

    private void changeCategory(String category) {
        tilesets.updateTileset(spriteId, "alex", request(category));
    }

    /** Sprites from before there were categories have none. */
    private static TilesetRequest request(String category) {
        return new TilesetRequest("Sprite", "data:image/png;base64,AA==", AssetType.CHARACTER, null, null, null, null, null, null, null,
                category == null ? Map.of() : Map.of("category", category));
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
