package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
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
import tessera.tile.backend.editor.model.AssetType;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetRequest;

/** Stores the parts of sprites on PostgreSQL. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password=",
        "asset.storage.base-path=target/test-assets"
})
class SpritePartsPostgresTest {
    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired private TilesetService tilesets;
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
        spriteId = createSprite(projectId, "Weapons", Map.of());
    }

    @Test
    void storesFramesAndStepsWithSeveralParts() {
        var metadata = Map.<String, Object>of("states", states(part(spriteId, -5, "back"), part(null, 3, "front")), "actions", actions(part(spriteId, 1, "front"), part(null, 2, "back")));
        long hero = createSprite(projectId, "Hero", metadata);
        assertThat(tilesets.listTilesets(projectId, "alex")).filteredOn(tileset -> tileset.id() == hero)
                .singleElement().satisfies(tileset -> assertThat(jsonOf(tileset.metadata())).isEqualTo(jsonOf(metadata)));
    }

    @Test
    void rejectsInvalidPartsOfStates() {
        long hero = createSprite(projectId, "Hero", Map.of());
        long foreign = createSprite(otherProjectId, "Foreign", Map.of());
        var before = jdbc.queryForMap("SELECT * FROM tileset WHERE id = ?", hero);
        for (var invalid : List.of(part(foreign, 0, "front"), part(999_999L, 0, "front"), part(spriteId, 513, "front"), part(spriteId, 0, "middle"))) {
            assertThatIllegalArgumentException().isThrownBy(() -> save(hero, "Hero", Map.of("states", states(invalid))));
            assertThatIllegalArgumentException().isThrownBy(() -> save(hero, "Hero", Map.of("actions", actions(part(null, 0, "back"), invalid))));
        }
        var moved = Map.of("id", "s", "name", "idle", "frames", List.of(Map.of("duration", 100, "placeX", 600)));
        assertThatIllegalArgumentException().isThrownBy(() -> save(hero, "Hero", Map.of("states", List.of(moved))));
        assertThat(jdbc.queryForMap("SELECT * FROM tileset WHERE id = ?", hero)).isEqualTo(before);
    }

    @Test
    void aDeletedSpriteDoesNotBlockSaving() {
        long hero = createSprite(projectId, "Hero", Map.of("states", states(part(spriteId, 0, "front"))));
        jdbc.update("DELETE FROM tileset WHERE id = ?", spriteId);
        save(hero, "Hero", Map.of("states", states(part(spriteId, 4, "front"))));
    }

    @Test
    void aSpriteThatOthersUseCannotBeDeleted() {
        long hero = createSprite(projectId, "Hero", Map.of("states", states(part(spriteId, 0, "front"))));
        long villain = createSprite(projectId, "Villain", Map.of("actions", actions(part(spriteId, 0, "back"))));
        assertConflict(() -> tilesets.deleteTileset(spriteId, "alex"), "Sprite \"Weapons\" is still used as held art or as a part by these sprites: Hero, Villain.");
        save(hero, "Hero", Map.of("states", states(part(hero, 0, "front"))));
        tilesets.deleteTileset(villain, "alex");
        tilesets.deleteTileset(spriteId, "alex");
        // Its own picture does not protect a sprite.
        tilesets.deleteTileset(hero, "alex");
        assertThat(tilesets.listTilesets(projectId, "alex")).isEmpty();
    }

    /** Without this, a tab from before the update would lose the mirroring or the held art. */
    @Test
    void rejectsFieldsOfOldEditors() {
        long id = createSprite(projectId, "Hero", Map.of());
        var frame = Map.of("duration", 100, "flip", true);
        assertThatThrownBy(() -> save(id, "Hero", Map.of("states", List.of(Map.of("id", "s", "name", "idle", "frames", List.of(frame))))))
                .hasMessage("The field \"flip\" of a sprite frame is not supported anymore. Reload the editor.");
        var step = Map.of("id", "r", "duration", 80, "held", Map.of("order", "front"), "parts", List.of());
        assertThatThrownBy(() -> save(id, "Hero", Map.of("actions", List.of(Map.of("id", "swing", "name", "Swing",
                "sequences", Map.of("right", Map.of("steps", List.of(step))))))))
                .hasMessage("The field \"held\" of a sprite step is not supported anymore. Reload the editor.");
        assertThat(tilesets.getTileset(id, "alex").metadata()).isEmpty();
    }

    // ── Helpers ─────────────────────────────────────────────────────────────

    private static void assertConflict(ThrowingCallable action, String reason) {
        assertThatThrownBy(action).isInstanceOfSatisfying(ResponseStatusException.class, error -> {
            assertThat(error.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(error.getReason()).contains(reason);
        });
    }

    private static Map<String, Object> part(Long sprite, int offsetX, String order) {
        var part = new HashMap<String, Object>(Map.of("frame", Map.of("col", 0, "row", 0, "spanX", 1, "spanY", 2, "offsetX", 0, "offsetY", 0, "duration", 100),
                "offsetX", offsetX, "offsetY", -2, "order", order, "flipY", true));
        part.put("spriteId", sprite);
        return part;
    }

    @SafeVarargs
    private static List<Map<String, Object>> states(Map<String, Object>... parts) {
        return List.of(Map.of("id", "s", "name", "idle", "frames", List.of(Map.of("duration", 100, "placeX", -3, "parts", List.of(parts)))));
    }

    @SafeVarargs
    private static List<Map<String, Object>> actions(Map<String, Object>... parts) {
        var step = Map.of("id", "r", "duration", 80, "parts", List.of(parts));
        return List.of(Map.of("id", "swing", "name", "Swing", "sequences", Map.of("right", Map.of("steps", List.of(step)))));
    }

    private static JsonNode jsonOf(Object value) {
        try {
            return new ObjectMapper().readTree(new ObjectMapper().writeValueAsString(value));
        } catch (JsonProcessingException exception) {
            throw new AssertionError(exception);
        }
    }

    private void save(long id, String name, Map<String, Object> metadata) {
        tilesets.updateTileset(id, "alex", request(name, metadata));
    }

    private long createSprite(long project, String name, Map<String, Object> metadata) {
        return tilesets.createTileset(project, "alex", request(name, metadata)).id();
    }

    private static TilesetRequest request(String name, Map<String, Object> metadata) {
        return new TilesetRequest(name, "data:image/png;base64,AA==", AssetType.CHARACTER, null, null, null, null, null, null, null, metadata);
    }

    private long insert(String sql, Object... values) {
        return jdbc.queryForObject(sql, Long.class, values);
    }
}
