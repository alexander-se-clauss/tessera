package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Runs migration V55. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class EffectSpritesMigrationTest {
    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        jdbc = new JdbcTemplate(MigrationDatabase.at("54"));
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");
        tileset(1, "Hero", "CHARACTER", "{\"states\": []}", "[]");
        tileset(2, "Puff", "CHARACTER", "{\"category\": \"effect\"}", "[]");
    }

    @Test
    void effectSpritesAndDeletedSpritesStay() {
        tileset(3, "Outdoor", "ENVIRONMENT", "{}", groups("{\"spriteId\": 2, \"stateId\": \"a\"}"));
        tileset(4, "Cave", "ENVIRONMENT", "{}", groups("{\"spriteId\": 99, \"stateId\": \"a\"}"));
        tileset(5, "Town", "ENVIRONMENT", "{}", groups("null"));
        var before = everything();

        migrate();

        assertThat(everything()).isEqualTo(before);
    }

    @Test
    void aCharacterSpriteStopsTheMigrationAndChangesNothing() {
        tileset(3, "Outdoor", "ENVIRONMENT", "{}", groups("{\"spriteId\": 1, \"stateId\": \"a\"}"));
        var before = everything();

        assertThatThrownBy(this::migrate).hasMessageContaining(
                "tileset 3 \"Outdoor\", group \"Bushes\", tile 7: its destruction effect uses the character sprite \"Hero\"");

        assertThat(everything()).isEqualTo(before);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history WHERE version = '55' AND success", Long.class)).isZero();
    }

    private void migrate() {
        MigrationDatabase.migrate(jdbc.getDataSource(), "55");
    }

    private static String groups(String effect) {
        return """
                [{"id": "a", "name": "Plain"}, {"id": "b", "name": "Bushes", "metadata": {"tileOverrides": {
                  "6": {"solid": true}, "7": {"contactReactions": {"destructible": true, "destructionEffect": %s}}}}}]""".formatted(effect);
    }

    private void tileset(long id, String name, String assetType, String metadata, String groups) {
        jdbc.update("""
                INSERT INTO tileset (id, project_id, name, image_url, tile_width, tile_height, columns, rows, margin, spacing, asset_type, metadata, editor_groups)
                VALUES (?, 1, ?, '/sheet.png', 16, 16, 4, 4, 0, 0, ?, ?::jsonb, ?::jsonb)""", id, name, assetType, metadata, groups);
    }

    private List<Map<String, Object>> everything() {
        return jdbc.queryForList("SELECT id, name, metadata::text, editor_groups::text, updated_at FROM tileset ORDER BY id");
    }
}
