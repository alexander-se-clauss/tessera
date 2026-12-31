package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Runs migration V41 on stored events. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class RetiredEventsMigrationTest {
    private static final String KEY = "{\"type\": \"item\", \"itemType\": \"small_key\", \"amount\": 1, \"consume\": true, \"triggerId\": \"open\"}";

    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    private DriverManagerDataSource dataSource;
    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        dataSource = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        jdbc = new JdbcTemplate(dataSource);
        jdbc.execute("DROP SCHEMA public CASCADE");
        jdbc.execute("CREATE SCHEMA public");
        // V40 belongs to another ticket and does not change the events.
        Flyway.configure().dataSource(dataSource).target("39").load().migrate();
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");
        jdbc.update("""
                INSERT INTO game_map (id, project_id, name, width, height, tile_width, tile_height, layers, objects, phases)
                VALUES (1, 1, 'Town', 5, 4, 16, 16, '[]', '[{"properties": {"firesTriggerId": "old", "interaction": {"type": "talk"}}}]',
                        '[{"phaseId": "a", "objects": {"added": [], "changed": [{"id": "b", "fields": {"properties": null}}], "removed": []}}]')
                """);
    }

    @ParameterizedTest
    @ValueSource(strings = {"NPC", "DOOR", "ITEM", "TELEPORT", "SCRIPT", "CUSTOM", "WARP", "CHECKPOINT"})
    void anEventWithAnInteractionBecomesATriggerAndKeepsEverythingElse(String type) {
        insert(1, type, "{\"interaction\": %s, \"oneTime\": true, \"note\": \"kept\"}".formatted(KEY));
        var before = events();

        migrate();

        before.getFirst().put("type", "TRIGGER");
        assertThat(events()).isEqualTo(before);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            // The game used the older ID only without another one.
            "{\"type\": \"trigger\"}                     | {\"type\": \"trigger\", \"triggerId\": \"old\"}",
            "{\"type\": \"item\", \"triggerId\": \"\"}   | {\"type\": \"item\", \"triggerId\": \"old\"}",
            "{\"type\": \"item\", \"triggerId\": null}   | {\"type\": \"item\", \"triggerId\": \"old\"}",
            "{\"type\": \"trigger\", \"triggerId\": \"own\"} | {\"type\": \"trigger\", \"triggerId\": \"own\"}",
            "null                                        | null",
    })
    void theOlderTriggerIdMovesIntoTheInteraction(String interaction, String expected) {
        insert(1, "TRIGGER", "{\"interaction\": %s, \"firesTriggerId\": \"old\"}".formatted(interaction));

        migrate();

        assertThat(properties(1)).isEqualTo(normalized("{\"interaction\": %s}".formatted(expected)));
    }

    @Test
    void currentEventsAndMapsStayAsTheyAre() {
        insert(1, "TRIGGER", "{\"interaction\": %s, \"activation\": \"on_enter\"}".formatted(KEY));
        insert(2, "TRIGGER", "{}");
        insert(3, "WARP", "{\"interaction\": null}");
        insert(4, "WARP", "{\"destination\": {\"mapId\": 1, \"x\": 0, \"y\": 0}, \"bidirectional\": true}");
        insert(5, "CHECKPOINT", "{\"activation\": \"on_enter\", \"interaction\": null}");
        insert(6, "MESSAGE", "{\"text\": \"Hello\"}");
        insert(7, "SOUND", "{\"sound\": {\"action\": \"music\"}}");
        insert(8, "ADVANCE_STORY", "{\"fromPhase\": \"a\"}");
        insert(9, "GAME_END", "{\"victoryMessage\": null}");
        var events = events();
        var maps = jdbc.queryForList("SELECT id, version, objects::text, phases::text FROM game_map");

        migrate();

        assertThat(events()).isEqualTo(events);
        assertThat(jdbc.queryForList("SELECT id, version, objects::text, phases::text FROM game_map")).isEqualTo(maps);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "NPC        | {\"dialogue\": \"Hi\"}",
            "SCRIPT     | {}",
            "DOOR       | {\"interaction\": null, \"firesTriggerId\": \"old\"}",
            "CUSTOM     | {\"interaction\": {\"type\": \"talk\"}}",
            "QUEST      | {\"interaction\": {\"type\": \"trigger\"}}",
            "WARP       | {\"interaction\": {\"type\": \"talk\"}}",
            "WARP       | {\"interaction\": {\"type\": \"trigger\"}, \"destination\": {\"mapId\": 1, \"x\": 0, \"y\": 0}}",
            "CHECKPOINT | {\"interaction\": {\"type\": \"trigger\"}, \"activation\": \"on_enter\"}",
    })
    void anEventWithoutAnEquivalentStopsTheMigrationAndChangesNothing(String type, String properties) {
        insert(1, "DOOR", "{\"interaction\": {\"type\": \"trigger\"}, \"firesTriggerId\": \"old\"}");
        insert(27, type, properties);
        var before = events();

        assertThatThrownBy(this::migrate).hasMessageContaining("map_event 27 \"Event 27\" on map 1").hasMessageNotContaining("map_event 1 ");

        assertThat(events()).isEqualTo(before);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history WHERE version = '41' AND success", Long.class)).isZero();
    }

    private void migrate() {
        Flyway.configure().dataSource(dataSource).target("41").load().migrate();
    }

    private void insert(long id, String type, String properties) {
        jdbc.update("""
                INSERT INTO map_event (id, map_id, name, x, y, type, icon_tile, properties, updated_at)
                VALUES (?, 1, ?, 1, 2, ?, '{"tilesetId": 1, "tileIndex": 2}', ?::jsonb, '2026-01-01')
                """, id, "Event " + id, type, properties);
    }

    private List<Map<String, Object>> events() {
        return jdbc.queryForList("SELECT id, map_id, name, x, y, type, icon_tile::text, properties::text, created_at, updated_at FROM map_event ORDER BY id");
    }

    private String properties(long id) {
        return jdbc.queryForObject("SELECT properties::text FROM map_event WHERE id = ?", String.class, id);
    }

    private String normalized(String json) {
        return jdbc.queryForObject("SELECT (?::jsonb)::text", String.class, json);
    }
}
