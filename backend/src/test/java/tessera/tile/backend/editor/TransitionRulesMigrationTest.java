package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Runs the migrations V25.1 to V27 on tiles with transitions. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class TransitionRulesMigrationTest {
    private static final String STATES = "\"isStateful\": true, \"stateDefs\": [{\"id\": \"a\"}, {\"id\": \"b\"}]";
    private static final String REQUIREMENT = "{\"item\": \"small_key\", \"consume\": true}";

    /** Every test gets its own empty database. */
    @Container
    private final PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:17-alpine");

    private DriverManagerDataSource dataSource;
    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        dataSource = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        jdbc = new JdbcTemplate(dataSource);
        Flyway.configure().dataSource(dataSource).target("25").load().migrate();
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");
        // Tile 17 has the slot 1,1 and the ID 77. Tile 0 has states without transitions.
        tileset("""
                [{"id": "g", "tiles": ["0,0", "1,1", "2,0"], "tileRefs": [{"tileId": 1}, {"tileId": 77}, {"tileId": 3}],
                  "metadata": {"width": 3, "tileOverrides": {"1": {%1$s}, "77": {"solid": true, %1$s, "stateTransitions": [
                    {"id": "t1", "fromStateId": "a", "toStateId": "b", "condition": "on_touched", "requirement": %2$s},
                    {"id": "t2", "fromStateId": "b", "toStateId": "a", "condition": "on_trigger"}]}}}},
                 {"id": "h", "tiles": [], "metadata": {}}]""".formatted(STATES, REQUIREMENT));
    }

    @Test
    void everyPlacedObjectGetsTheRulesOfItsTile() {
        UUID door = type(17);
        map(object(door, "\"currentState\": \"b\""), object(type(0), "\"currentState\": \"a\""), object(door, ""));
        map(object(type(0), ""));
        run();

        String rules = "\"transitionRules\": {\"t1\": {\"condition\": \"on_touched\", \"requirement\": %s}, \"t2\": {\"condition\": \"on_trigger\"}}".formatted(REQUIREMENT);
        List<String> properties = jdbc.queryForList("""
                SELECT (item -> 'properties')::text FROM game_map, jsonb_array_elements(objects) WITH ORDINALITY AS list (item, position)
                ORDER BY game_map.id, position""", String.class);
        assertThat(properties).hasSize(4);
        assertJson(properties.get(0), "{\"currentState\": \"b\", %s}".formatted(rules));
        assertJson(properties.get(1), "{\"currentState\": \"a\"}");
        assertJson(properties.get(2), "{%s}".formatted(rules));
        assertJson(properties.get(3), "{}");
        assertThat(jdbc.queryForList("SELECT version FROM game_map ORDER BY id", Long.class)).containsExactly(1L, 0L);
    }

    @Test
    void rulesThatWereAlreadySetForAnObjectAreKept() {
        UUID door = type(17);
        String own = "\"listener\": {\"triggerId\": \"ew_switch\"}, \"transitionRules\": {\"t1\": {\"condition\": \"on_trigger\"}}";
        map(object(door, own), object(door, "\"transitionRules\": {}"), object(door, ""));
        run();

        List<String> properties = jdbc.queryForList("""
                SELECT (item -> 'properties')::text FROM game_map, jsonb_array_elements(objects) WITH ORDINALITY AS list (item, position)
                ORDER BY position""", String.class);
        assertJson(properties.get(0), "{%s}".formatted(own));
        assertJson(properties.get(1), "{\"transitionRules\": {}}");
        assertThat(properties.get(2)).contains("small_key").doesNotContain("ownTransitionRules");
    }

    @Test
    void theTileKeepsOnlyFromAndTo() {
        String before = groups();
        run();

        assertJson(groups(), before.replace(", \"condition\": \"on_touched\"", "").replace(", \"condition\": \"on_trigger\"", "")
                .replace("\"condition\": \"on_touched\", ", "").replace("\"condition\": \"on_trigger\", ", "")
                .replaceAll(", \"requirement\": \\{[^}]*}", ""));
        assertThat(groups()).contains("fromStateId", "toStateId", "\"solid\": true").doesNotContain("condition", "requirement");
    }

    private void run() {
        Flyway.configure().dataSource(dataSource).target("27").load().migrate();
    }

    private String groups() {
        return jdbc.queryForObject("SELECT editor_groups::text FROM tileset", String.class);
    }

    private void assertJson(String actual, String expected) {
        assertThat(actual).isEqualTo(jdbc.queryForObject("SELECT (?::jsonb)::text", String.class, expected));
    }

    private static String object(UUID type, String properties) {
        return "{\"id\": \"%s\", \"objectTypeId\": \"%s\", \"x\": 1, \"y\": 1, \"properties\": {%s}}".formatted(UUID.randomUUID(), type, properties);
    }

    private void map(String... objects) {
        jdbc.update("""
                INSERT INTO game_map (project_id, name, width, height, tile_width, tile_height, layers, objects)
                VALUES (1, 'Map', 5, 5, 16, 16, '[]'::jsonb, ?::jsonb)""", "[" + String.join(",", objects) + "]");
    }

    private UUID type(int tileIndex) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO object_type (id, project_id, tileset_id, name, category, span_x, span_y, config)
                VALUES (?, 1, 1, 'Door', 'decoration', 1, 1, ?::jsonb)""", id, "{\"visual\": {\"tileIndex\": %d}}".formatted(tileIndex));
        return id;
    }

    private void tileset(String groups) {
        jdbc.update("""
                INSERT INTO tileset (id, project_id, name, image_url, asset_type, tile_width, tile_height, columns, rows,
                                     margin, spacing, type, editor_groups, tile_map)
                VALUES (1, 1, 'Tiles', '/a.png', 'ENVIRONMENT', 16, 16, 16, 2, 0, 0, 'object', ?::jsonb,
                        '{"0,0": {}, "1,1": {}, "2,0": {}, "5,0": {}}'::jsonb)""", groups);
    }
}
