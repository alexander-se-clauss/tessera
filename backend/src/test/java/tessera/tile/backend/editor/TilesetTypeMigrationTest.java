package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Runs migration V53. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class TilesetTypeMigrationTest {
    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        jdbc = new JdbcTemplate(MigrationDatabase.at("52"));
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");
    }

    @Test
    void removesACopyOfTheType() {
        tileset(1, "object", "{\"type\": \"object\", \"category\": \"effect\", \"states\": [{\"type\": \"a\"}]}");
        tileset(2, "background", "{\"type\": \"background\"}");
        tileset(3, "object", "{\"type\": null}");
        tileset(4, "object", "{\"kind\": \"sprite\"}");

        migrate();

        assertThat(jdbc.queryForList("SELECT type || ' ' || metadata FROM tileset ORDER BY id", String.class)).containsExactly(
                "object {\"states\": [{\"type\": \"a\"}], \"category\": \"effect\"}", "background {}", "object {}", "object {\"kind\": \"sprite\"}");
    }

    @Test
    void anotherTypeStopsTheMigrationAndChangesNothing() {
        tileset(1, "object", "{\"type\": \"object\"}");
        tileset(2, "background", "{\"type\": \"object\"}");

        assertThatThrownBy(this::migrate)
                .hasMessageContaining("tileset 2 \"Sheet\": its type is \"background\", but its metadata has the type \"object\"");

        assertThat(jdbc.queryForList("SELECT metadata ->> 'type' FROM tileset ORDER BY id", String.class)).containsExactly("object", "object");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history WHERE version = '53' AND success", Long.class)).isZero();
    }

    private void migrate() {
        MigrationDatabase.migrate(jdbc.getDataSource(), "53");
    }

    private void tileset(long id, String type, String metadata) {
        jdbc.update("""
                INSERT INTO tileset (id, project_id, name, image_url, tile_width, tile_height, columns, rows, margin, spacing, type, metadata)
                VALUES (?, 1, 'Sheet', '/sheet.png', 16, 16, 4, 4, 0, 0, ?, ?::jsonb)""", id, type, metadata);
    }
}
