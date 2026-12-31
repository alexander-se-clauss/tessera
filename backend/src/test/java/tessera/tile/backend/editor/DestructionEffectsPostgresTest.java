package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.Stream;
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

/** Stores the destruction effects of tiles on PostgreSQL. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password=",
        "asset.storage.base-path=target/test-assets"
})
class DestructionEffectsPostgresTest {
    private static final Map<String, Object> PUFF = Map.of("id", "puff", "name", "Puff right", "frames", List.of(Map.of("duration", 100)));
    private static final Map<String, Object> LEFT = Map.of("id", "left", "name", "Puff left", "frames", List.of(), "mirrorOf", "puff");
    private static final Map<String, Object> EMPTY = Map.of("id", "empty", "name", "Empty", "frames", List.of());

    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired private TilesetService tilesets;
    @Autowired private JdbcTemplate jdbc;

    private long projectId;
    private long otherProjectId;
    private long spriteId;
    private long outdoorId;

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
        spriteId = createSprite(projectId, PUFF, LEFT, EMPTY);
        outdoorId = createTileset(projectId, "Outdoor");
    }

    @Test
    void storesAnEffectForEachTile() {
        saveGroups(outdoorId, group("Bushes", effect(spriteId, "puff", 0)), group("Pots", effect(spriteId, "left", -4)));
        assertThat(jdbc.queryForList("""
                SELECT groups #>> '{metadata,tileOverrides,1,contactReactions,destructionEffect,stateId}' || ' ' ||
                       (groups #>> '{metadata,tileOverrides,1,contactReactions,destructionEffect,offsetX}')
                FROM tileset, jsonb_array_elements(editor_groups) AS groups WHERE id = ?""", String.class, outdoorId))
                .containsExactly("puff 0", "left -4");
        saveGroups(outdoorId, group("Bushes", null));
    }

    @Test
    void rejectsArtThatCannotBeShown() {
        saveGroups(outdoorId, group("Bushes", effect(spriteId, "puff", 0)));
        var before = jdbc.queryForMap("SELECT * FROM tileset WHERE id = ?", outdoorId);
        long foreign = createSprite(otherProjectId, PUFF);
        for (var invalid : List.of(effect(foreign, "puff", 0), effect(outdoorId, "puff", 0), effect(999_999, "puff", 0),
                effect(spriteId, "gone", 0), effect(spriteId, "empty", 0), effect(spriteId, "Puff right", 0))) {
            assertThatIllegalArgumentException().isThrownBy(() -> saveGroups(outdoorId, group("Bushes", invalid)));
        }
        assertThat(jdbc.queryForMap("SELECT * FROM tileset WHERE id = ?", outdoorId)).isEqualTo(before);
    }

    @Test
    void aBrokenStoredEffectDoesNotBlockOtherChanges() {
        saveGroups(outdoorId, group("Bushes", effect(spriteId, "puff", 0)));
        jdbc.update("DELETE FROM tileset WHERE id = ?", spriteId);
        saveGroups(outdoorId, group("Shrubs", effect(spriteId, "puff", 5)));
        assertThatIllegalArgumentException().isThrownBy(() -> saveGroups(outdoorId, group("Shrubs", effect(spriteId, "left", 5))));
    }

    @Test
    void onlyEffectSpritesCanBeAssigned() {
        makeCharacter(spriteId);
        assertThatIllegalArgumentException().isThrownBy(() -> saveGroups(outdoorId, group("Bushes", effect(spriteId, "puff", 0))))
                .withMessage("\"Sprite\" is a character sprite. Choose an effect sprite for the destruction effect.");
    }

    @Test
    void anOlderEffectWithACharacterSpriteStaysUntilItIsCorrected() {
        saveGroups(outdoorId, group("Bushes", effect(spriteId, "puff", 0)), group("Pots", null));
        makeCharacter(spriteId);

        saveGroups(outdoorId, group("Shrubs", effect(spriteId, "puff", 5)), group("Pots", null));
        assertThatIllegalArgumentException().isThrownBy(() -> saveGroups(outdoorId, group("Shrubs", effect(spriteId, "left", 5))));
        assertThatIllegalArgumentException().isThrownBy(() -> saveGroups(outdoorId, groupWithTiles("Shrubs", effect(spriteId, "puff", 5), "1", "2")));
        // Older tilesets can number their tiles again. The same tile can be in several groups.
        saveGroups(outdoorId, groupWithTiles("Shrubs", effect(spriteId, "puff", 5), "3"), groupWithTiles("Copy", effect(spriteId, "puff", 5), "3"));

        long copyId = createSprite(projectId, PUFF, LEFT);
        saveGroups(outdoorId, group("Shrubs", effect(copyId, "puff", 5)));
        assertThatIllegalArgumentException().isThrownBy(() -> saveGroups(outdoorId, group("Shrubs", effect(spriteId, "puff", 5))));
        assertThat(tilesets.getTileset(spriteId, "alex").metadata()).containsEntry("states", List.of(PUFF, LEFT, EMPTY));
    }

    @Test
    void theCategoryOfAUsedEffectCannotChange() {
        saveGroups(outdoorId, group("Bushes", effect(spriteId, "puff", 0)));
        var character = new TilesetRequest("Sprite", null, AssetType.CHARACTER, null, null, null, null, null, null, null, Map.of("states", List.of(PUFF, LEFT)));
        assertConflict(() -> tilesets.updateTileset(spriteId, "alex", character), "Outdoor (Bushes)");
        // An older sprite that only effects use becomes an effect sprite.
        makeCharacter(spriteId);
        saveSprite(PUFF, LEFT);
        assertThat(tilesets.getTileset(spriteId, "alex").metadata()).containsEntry("category", "effect");
        saveGroups(outdoorId, group("Bushes", null));
        tilesets.updateTileset(spriteId, "alex", character);
    }

    @Test
    void aUsedSpriteCannotBeDeleted() {
        long caveId = createTileset(projectId, "Cave");
        saveGroups(outdoorId, group("Bushes", effect(spriteId, "puff", 0)), group("Pots", effect(spriteId, "left", 0)), group("Ground", null));
        saveGroups(caveId, group("Rocks", effect(spriteId, "puff", 0)));
        assertConflict(() -> tilesets.deleteTileset(spriteId, "alex"),
                "Sprite \"Sprite\" is still used by destruction effects in these tile groups: Cave (Rocks), Outdoor (Bushes), Outdoor (Pots).");
        tilesets.deleteTileset(caveId, "alex");
        saveGroups(outdoorId, group("Bushes", null));
        tilesets.deleteTileset(spriteId, "alex");
        assertThat(tilesets.listTilesets(projectId, "alex")).hasSize(1);
    }

    @Test
    void aUsedStateKeepsItsFrames() {
        saveGroups(outdoorId, group("Bushes", effect(spriteId, "left", 0)));
        var emptied = Map.<String, Object>of("id", "puff", "name", "Puff right", "frames", List.of());
        assertConflict(() -> saveSprite(PUFF), "Without frames, \"Puff left\" cannot be shown by destruction effects in these tile groups: Outdoor (Bushes).");
        assertConflict(() -> saveSprite(emptied, LEFT), "Outdoor (Bushes)");
        assertConflict(() -> tilesets.updateTileset(spriteId, "alex", request("Sprite", AssetType.ENVIRONMENT, PUFF, LEFT)), "Outdoor (Bushes)");

        // Its source is not used itself. An unlinked copy, another name and other states are fine.
        var unlinked = Map.<String, Object>of("id", "left", "name", "Dust", "frames", List.of(Map.of("duration", 50)));
        saveSprite(unlinked);
        saveGroups(outdoorId, group("Bushes", null));
        saveSprite(PUFF);
    }

    // ── Helpers ─────────────────────────────────────────────────────────────

    private static void assertConflict(ThrowingCallable action, String reason) {
        assertThatThrownBy(action).isInstanceOfSatisfying(ResponseStatusException.class, error -> {
            assertThat(error.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(error.getReason()).contains(reason);
        });
    }

    private static Map<String, Object> effect(long sprite, String state, int offsetX) {
        return Map.of("spriteId", sprite, "stateId", state, "offsetX", offsetX, "offsetY", 0);
    }

    /** Like a sprite from before there were categories. */
    private void makeCharacter(long id) {
        jdbc.update("UPDATE tileset SET metadata = metadata - 'category' WHERE id = ?", id);
    }

    private static Map<String, Object> group(String name, Map<String, Object> effect) {
        return groupWithTiles(name, effect, "1");
    }

    private static Map<String, Object> groupWithTiles(String name, Map<String, Object> effect, String... tileIds) {
        var reactions = new HashMap<String, Object>(Map.of("destructible", false, "hitPoints", 1, "responses", List.of()));
        reactions.put("destructionEffect", effect);
        return Map.of("id", name, "name", name, "tiles", List.of(), "metadata", Map.of("tileOverrides",
                Stream.of(tileIds).collect(Collectors.toMap(id -> id, id -> Map.of("contactReactions", reactions)))));
    }

    @SafeVarargs
    private void saveGroups(long tilesetId, Map<String, Object>... groups) {
        tilesets.updateTilesetGroups(tilesetId, "alex", List.of(groups));
    }

    @SafeVarargs
    private void saveSprite(Map<String, Object>... states) {
        tilesets.updateTileset(spriteId, "alex", request("Sprite", AssetType.CHARACTER, states));
    }

    @SafeVarargs
    private long createSprite(long project, Map<String, Object>... states) {
        return tilesets.createTileset(project, "alex", request("Sprite", AssetType.CHARACTER, states)).id();
    }

    private long createTileset(long project, String name) {
        return tilesets.createTileset(project, "alex", request(name, AssetType.ENVIRONMENT)).id();
    }

    @SafeVarargs
    private static TilesetRequest request(String name, AssetType type, Map<String, Object>... states) {
        return new TilesetRequest(name, "data:image/png;base64,AA==", type, null, null, null, null, null, null, null, Map.of("category", "effect", "states", List.of(states)));
    }

    private long insert(String sql, Object... values) {
        return jdbc.queryForObject(sql, Long.class, values);
    }
}
