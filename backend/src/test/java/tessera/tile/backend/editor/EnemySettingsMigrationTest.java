package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** TESS-544: Runs migration V43 on enemies without later settings. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class EnemySettingsMigrationTest {
    private static final String CURRENT = """
            {"moveSpeed": 1.5, "collisionBox": {"width": 8, "height": 6, "offsetX": 0, "offsetY": 0},
             "movement": {"type": "patrol", "radius": null, "axis": "vertical", "distance": 5}, "touchDamage": 2, "hitPoints": 4,
             "immuneTags": ["fire"], "senses": {"range": 3, "giveUpRange": 7, "needsClearView": false, "reaction": "turn", "followSpeed": 4.0},
             "attacks": [{"id": "a", "name": "Wait", "range": 1.5, "cooldown": 800, "sequence": [{"type": "pause", "duration": 200}]}],
             "sounds": {"enemyHurt": "off"}, "drops": {"heart": 25, "rupee1": 6, "rupee5": 3, "rupee10": 1}}""";
    /** What the editor and the preview used for a type without any settings. */
    private static final String INFERRED = """
            {"moveSpeed": 2.0, "collisionBox": {"width": 12, "height": 10, "offsetX": 2, "offsetY": 6},
             "movement": {"type": "stand", "radius": null, "axis": null, "distance": null}, "touchDamage": 0, "hitPoints": 1,
             "immuneTags": [], "senses": null, "attacks": [], "sounds": {},
             "drops": {"heart": 0, "rupee1": 0, "rupee5": 0, "rupee10": 0}}""";

    /** Every test gets its own empty database. */
    @Container
    private final PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:17-alpine");

    private DriverManagerDataSource dataSource;
    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        dataSource = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        jdbc = new JdbcTemplate(dataSource);
        migrate("42?");
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");
        jdbc.update("""
                INSERT INTO tileset (id, project_id, name, image_url, asset_type, tile_width, tile_height, columns, rows, margin, spacing)
                VALUES (1, 1, 'Slime', '/a.png', 'CHARACTER', 16, 16, 1, 1, 0, 0)""");
    }

    @Test
    void typesGetTheBehaviorThatWasInferred() {
        UUID empty = type("{}");
        UUID nulls = type("""
                {"moveSpeed": null, "collisionBox": null, "movement": null, "touchDamage": null, "hitPoints": null,
                 "immuneTags": null, "senses": null, "attacks": null, "sounds": null, "drops": null}""");
        UUID partial = type("{\"moveSpeed\": 4.0, \"movement\": {\"type\": \"wander\", \"radius\": 6, \"axis\": null, \"distance\": null}, \"hitPoints\": 9}");
        UUID current = type(CURRENT);
        migrate("43");

        assertJson(config(empty), INFERRED);
        assertJson(config(nulls), INFERRED);
        assertJson(config(partial), INFERRED.replace("\"moveSpeed\": 2.0", "\"moveSpeed\": 4.0").replace("\"hitPoints\": 1", "\"hitPoints\": 9")
                .replace("{\"type\": \"stand\", \"radius\": null", "{\"type\": \"wander\", \"radius\": 6"));
        assertJson(config(current), CURRENT);
    }

    @Test
    void placementsGetTheirReturnInAllPhases() {
        long old = map("""
                [{"id": "a", "x": 1}, {"id": "b", "returns": null, "triggerId": "door"}, {"id": "c", "returns": "never"}]""", """
                [{"phaseId": "p", "objects": {"added": [{"id": "o"}], "changed": [], "removed": []},
                  "enemies": {"added": [{"id": "d", "isBoss": true}, {"id": "e", "returns": "on_respawn"}], "removed": ["b"],
                    "changed": [{"id": "a", "fields": {"facing": "up", "drops": null}}, {"id": "c", "fields": {"returns": null, "music": null}}]}},
                 {"phaseId": "q", "enemies": null}]""");
        long current = map("[{\"id\": \"a\", \"returns\": \"never\"}]", "[{\"phaseId\": \"p\", \"enemies\": {\"added\": [], \"changed\": [], \"removed\": [\"a\"]}}]");
        long none = map("[]", "[]");
        String before = stored(current) + stored(none);
        migrate("43");

        assertJson(jdbc.queryForObject("SELECT enemies::text FROM game_map WHERE id = ?", String.class, old), """
                [{"id": "a", "x": 1, "returns": "on_room_exit"}, {"id": "b", "returns": "on_room_exit", "triggerId": "door"}, {"id": "c", "returns": "never"}]""");
        assertJson(jdbc.queryForObject("SELECT phases::text FROM game_map WHERE id = ?", String.class, old), """
                [{"phaseId": "p", "objects": {"added": [{"id": "o"}], "changed": [], "removed": []},
                  "enemies": {"added": [{"id": "d", "isBoss": true, "returns": "on_room_exit"}, {"id": "e", "returns": "on_respawn"}], "removed": ["b"],
                    "changed": [{"id": "a", "fields": {"facing": "up", "drops": null}}, {"id": "c", "fields": {"returns": "on_room_exit", "music": null}}]}},
                 {"phaseId": "q", "enemies": null}]""");
        assertThat(jdbc.queryForObject("SELECT version FROM game_map WHERE id = ?", Long.class, old)).isEqualTo(1);
        assertThat(stored(current) + stored(none)).isEqualTo(before);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "[] | configuration",
        "{\"movement\": {\"type\": \"wander\", \"radius\": null}} | movement",
        "{\"movement\": {\"axis\": \"vertical\"}} | movement",
        "{\"collisionBox\": {\"width\": 8}} | collision box",
        "{\"senses\": {\"range\": 3}} | senses"
    })
    void anIncompleteSettingStopsTheMigrationAndChangesNothing(String config, String reason) {
        UUID empty = type("{}");
        UUID broken = type(config);
        long map = map("[{\"id\": \"a\"}]", "[]");
        String before = stored(map);

        assertThatThrownBy(() -> migrate("43")).hasMessageContaining("enemy_type " + broken + " has an incomplete " + reason);
        assertJson(config(empty), "{}");
        assertThat(stored(map)).isEqualTo(before);
    }

    private void migrate(String target) {
        Flyway.configure().dataSource(dataSource).target(target).load().migrate();
    }

    private UUID type(String config) {
        return jdbc.queryForObject("INSERT INTO enemy_type (project_id, sprite_id, name, config) VALUES (1, 1, 'Slime', ?::jsonb) RETURNING id", UUID.class, config);
    }

    private String config(UUID type) {
        return jdbc.queryForObject("SELECT config::text FROM enemy_type WHERE id = ?", String.class, type);
    }

    private long map(String enemies, String phases) {
        return jdbc.queryForObject("""
                INSERT INTO game_map (project_id, name, width, height, tile_width, tile_height, layers, enemies, phases)
                VALUES (1, 'Map', 5, 5, 16, 16, '[]', ?::jsonb, ?::jsonb) RETURNING id""", Long.class, enemies, phases);
    }

    private String stored(long map) {
        return jdbc.queryForObject("SELECT game_map::text FROM game_map WHERE id = ?", String.class, map);
    }

    private void assertJson(String actual, String expected) {
        assertThat(actual).isEqualTo(jdbc.queryForObject("SELECT (?::jsonb)::text", String.class, expected));
    }
}
