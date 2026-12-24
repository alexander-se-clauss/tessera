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

/** Runs migration V24 on placed doors. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class DoorMigrationTest {
    private static final String KEY_TRANSITION = """
            {"id": "use-item", "fromStateId": "closed", "toStateId": "open", "condition": "on_interact",
             "requirement": {"item": "%s", "consume": %s}}""";
    private static final String OPEN = """
            {"id": "open", "fromStateId": "closed", "toStateId": "open", "condition": "on_trigger"}""";
    private static final String CLOSE = """
            {"id": "close", "fromStateId": "open", "toStateId": "closed", "condition": "on_trigger"}""";

    /** Every test gets its own empty database. */
    @Container
    private final PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:17-alpine");

    private DriverManagerDataSource dataSource;
    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        dataSource = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        jdbc = new JdbcTemplate(dataSource);
        Flyway.configure().dataSource(dataSource).target("23").load().migrate();
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");
        // Tile 17 has the slot 1,1 and the ID 77. Tile 5 is in no group, tile 6 not even in the image.
        tileset("""
                [{"id": "g", "tiles": ["0,0", "1,1", "2,0"], "tileRefs": [{"tileId": 1}, {"tileId": 77}, {"tileId": 3}],
                  "metadata": {"width": 3, "tileOverrides": {"77": {"solid": true}, "3": {"isStateful": true, "stateDefs": [{"id": "x"}]}}}}]""");
    }

    @Test
    void aKeyDoorNeedsItsItem() {
        String result = migrate(type(17), """
                "interaction": {"type": "door"}, "currentState": "closed", "initialState": "closed", "persistence": "one_shot", "firesTriggerId": "bell",
                "states": {"closed": {"sprite": {"tileIndex": 4}, "collision": "solid"}, "open": {"sprite": {"tileIndex": 9}, "collision": "passable"}},
                "trigger": {"type": "key", "requiredItem": "boss_key", "consume": false}""");

        assertJson(result, """
                {"interaction": null, "currentState": "closed", "initialStateId": "closed", "firesTriggerId": "bell",
                 "emitter": {"triggerId": "bell", "condition": "on_state_change"}}""");
        assertJson(settings("77"), "{\"solid\": true, %s}".formatted(states(4, 9, false, KEY_TRANSITION.formatted("boss_key", false))));
        assertThat(jdbc.queryForObject("SELECT version FROM game_map", Long.class)).isEqualTo(1);
    }

    @Test
    void aSignalDoorListensToItsSignalAndIsAbsentWithoutAnOpenSprite() {
        String result = migrate(type(0), """
                "interaction": {"type": "door"}, "currentState": "open", "persistence": "held", "trigger": {"type": "signal", "signalId": "go"}""");

        assertJson(result, """
                {"interaction": null, "currentState": "open", "initialStateId": "open", "listener": {"triggerId": "go"}}""");
        assertJson(settings("1"), "{%s}".formatted(states(0, 0, true, OPEN)));
    }

    @Test
    void aListeningDoorKeepsItsAction() {
        String result = migrate(type(0), """
                "interaction": {"type": "door"}, "listener": {"triggerId": "go", "action": "toggle"},
                "states": {"closed": {"sprite": {"tileIndex": 0}}, "open": {"sprite": {"tileIndex": 0}}}""");

        assertJson(result, """
                {"interaction": null, "currentState": "closed", "initialStateId": "closed", "listener": {"triggerId": "go"}}""");
        assertJson(settings("1"), "{%s}".formatted(states(0, 0, true, KEY_TRANSITION.formatted("small_key", true), OPEN, CLOSE)));
    }

    @Test
    void doorsOfOneTileGetTheMostFrequentSettings() {
        UUID type = type(0);
        String bossDoor = "\"interaction\": {\"type\": \"door\"}, \"trigger\": {\"type\": \"key\", \"requiredItem\": \"boss_key\"}";
        String keyDoor = "\"interaction\": {\"type\": \"door\"}, \"listener\": {\"triggerId\": \"go\", \"action\": \"open\"}";
        map(object(type, bossDoor), object(type, keyDoor));
        map(object(type(0), keyDoor));
        run();

        assertJson(settings("1"), "{%s}".formatted(states(0, 0, true, KEY_TRANSITION.formatted("small_key", true))));
        assertThat(properties()).hasSize(3).noneMatch(text -> text.contains("door") || text.contains("\"trigger\"") || text.contains("\"action\""));
        assertThat(properties()).filteredOn(text -> text.contains("\"targetStateId\": \"open\"")).hasSize(2);
    }

    @Test
    void aTileWithStatesKeepsThem() {
        String result = migrate(type(2), """
                "interaction": {"type": "door"}, "currentState": "x", "trigger": {"type": "signal", "signalId": "go"}""");

        assertJson(result, "{\"interaction\": null, \"currentState\": \"x\"}");
        assertJson(settings("3"), "{\"isStateful\": true, \"stateDefs\": [{\"id\": \"x\"}]}");
    }

    @Test
    void aTileWithoutAGroupGetsOne() {
        migrate(type(5), "\"interaction\": {\"type\": \"door\"}");

        assertThat(jdbc.queryForObject("SELECT editor_groups #>> '{1,name}' FROM tileset", String.class)).isEqualTo("Doors");
        assertJson(jdbc.queryForObject("SELECT (editor_groups #> '{1,metadata,tileOverrides,6}')::text FROM tileset", String.class),
                "{%s}".formatted(states(5, 5, true, KEY_TRANSITION.formatted("small_key", true))));
    }

    @Test
    void aDoorWhoseTileCannotHaveStatesKeepsItsCollision() {
        assertJson(migrate(type(6), "\"interaction\": {\"type\": \"door\"}, \"currentState\": \"open\""),
                "{\"interaction\": null, \"currentState\": \"open\", \"solidOverride\": false}");
    }

    @Test
    void otherObjectsLoseOnlyLeftoverSettings() {
        UUID type = type(0);
        String talk = "\"interaction\": {\"type\": \"talk\"}, \"currentState\": \"closed\"";
        map(object(type, talk + ", \"persistence\": \"held\", \"initialState\": \"closed\", \"listener\": {\"triggerId\": \"a\", \"action\": \"open\"}"));
        map(object(type, talk));
        run();

        assertThat(properties()).hasSize(2);
        assertJson(properties().getFirst(), "{%s, \"listener\": {\"triggerId\": \"a\"}}".formatted(talk));
        assertJson(properties().getLast(), "{%s}".formatted(talk));
        assertThat(jdbc.queryForList("SELECT version FROM game_map ORDER BY id", Long.class)).containsExactly(1L, 0L);
        assertThat(settings("1")).isNull();
    }

    private static String states(int closed, int open, boolean isAbsent, String... transitions) {
        return """
                "isStateful": true, "stateDefs": [
                  {"id": "closed", "name": "Closed", "collision": "solid", "sprite": {"tileIndex": %d, "x": 0, "y": 0}},
                  {"id": "open", "name": "Open", "collision": "passable", "sprite": {"tileIndex": %d, "x": 0, "y": 0}%s}],
                "stateTransitions": [%s]""".formatted(closed, open, isAbsent ? ", \"absent\": true" : "", String.join(",", transitions));
    }

    /** Migrates a map with one object and returns its properties. */
    private String migrate(UUID type, String properties) {
        map(object(type, properties));
        run();
        return properties().getFirst();
    }

    private void run() {
        Flyway.configure().dataSource(dataSource).target("24").load().migrate();
    }

    private List<String> properties() {
        return jdbc.queryForList("""
                SELECT (item -> 'properties')::text FROM game_map, jsonb_array_elements(objects) WITH ORDINALITY AS list (item, position)
                ORDER BY game_map.id, position""", String.class);
    }

    private String settings(String tileId) {
        return jdbc.queryForObject("SELECT (editor_groups #> ARRAY['0', 'metadata', 'tileOverrides', ?])::text FROM tileset", String.class, tileId);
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
