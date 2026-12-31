package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Runs the migration V42 on placed objects, story phases and tile settings. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class ObjectStateModelMigrationTest {
    private static final String KEY = "{'condition': 'on_interact', 'requirement': {'item': 'small_key', 'consume': true}}";
    /** The object types by the tile that they show. */
    private static final String PLAIN = "00000000-0000-0000-0000-000000000000";
    private static final String DOOR = "00000000-0000-0000-0000-000000000017";
    private static final String OFF = "00000000-0000-0000-0000-000000000002";
    private static final String BUSH = "00000000-0000-0000-0000-000000000003";
    private static final String MISSING = "00000000-0000-0000-0000-000000000099";

    /** Every test gets its own empty database. */
    @Container
    private final PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:17-alpine");

    private DriverManagerDataSource dataSource;
    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        dataSource = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        jdbc = new JdbcTemplate(dataSource);
        Flyway.configure().dataSource(dataSource).target("39").load().migrate();
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name, story) VALUES (1, 1, 'One', ?::jsonb)",
                json("{'revision': 1, 'phases': [{'id': 'p1', 'name': 'One'}, {'id': 'p2', 'name': 'Two'}]}"));
        // Tile 17 has the slot 1,1 and the ID 77. Tile 2 has no reference, so its ID is 3. Its states are off.
        tileset("""
                [{'id': 'a', 'tiles': ['1,1', '2,0'], 'tileRefSlots': ['5,1', '1,1'], 'tileRefs': [{'tileId': 6}, {'tileId': 77}],
                  'metadata': {'width': 2, 'tileOverrides': {
                    '77': {'solid': true, 'isStateful': true, 'stateDefs': [{'id': 'closed', 'name': 'Closed'}, {'id': 'open', 'name': 'Open'}],
                      'stateTransitions': [{'id': 't1', 'fromStateId': 'closed', 'toStateId': 'open'}, {'id': 't2', 'fromStateId': 'open', 'toStateId': 'closed'}]},
                    '3': {'isStateful': false, 'stateDefs': [{'id': 'x'}], 'stateTransitions': [{'id': 't3', 'fromStateId': 'x', 'toStateId': 'x'}]}}}},
                 {'id': 'b', 'tiles': ['3,0'], 'tileRefs': [{'tileId': 4}], 'metadata': {'tileOverrides': {'4': {'contactReactions':
                    {'hitPoints': 2, 'responses': [{'contactTag': 'blade', 'type': 'damage'}]}}}}},
                 {'id': 'c', 'tiles': []}]""");
        for (String type : List.of(PLAIN, DOOR, OFF, BUSH)) {
            jdbc.update("""
                    INSERT INTO object_type (id, project_id, tileset_id, name, category, span_x, span_y, config)
                    VALUES (?::uuid, 1, 1, 'Type', 'decoration', 1, 1, ?::jsonb)""", type,
                    json("{'visual': {'tileIndex': %d}, 'defaultSolid': true}".formatted(Integer.parseInt(type.substring(34)))));
        }
    }

    @Test
    void equalRulesOfAllTransitionsBecomeOneRule() {
        String same = "{'condition': 'on_interact', 'requirement': {'item': 'small_key', 'itemId': '', 'consume': true}}";
        assertConverted(DOOR, "{'transitionRules': {'t1': %s, 't2': %s}}".formatted(KEY, same), "{'transitionRule': %s}".formatted(KEY));
        // States that are off keep their transitions.
        assertConverted(OFF, "{'transitionRules': {'t3': {'condition': 'on_touched'}}}", "{'transitionRule': {'condition': 'on_touched'}}");
        // The game has only used the single rule.
        assertConverted(DOOR, "{'transitionRule': {'condition': 'on_touched'}, 'transitionRules': {'t1': %s}}".formatted(KEY),
                "{'transitionRule': {'condition': 'on_touched'}}");
    }

    @Test
    void rulesWithoutATransitionHaveNoEffectAndAreLeftOut() {
        assertConverted(DOOR, "{'transitionRules': {'t1': %1$s, 't2': %1$s, 'deleted': {'condition': 'on_touched'}}}".formatted(KEY),
                "{'transitionRule': %s}".formatted(KEY));
        assertConverted(DOOR, "{'transitionRules': {'deleted': %s}}".formatted(KEY), "{}");
        assertConverted(DOOR, "{'transitionRules': {}}", "{}");
        assertConverted(PLAIN, "{'transitionRules': {'deleted': %s}}".formatted(KEY), "{}");
    }

    @Test
    void theInitialStateIsTheOnlyStoredOne() {
        assertConverted(DOOR, "{'currentState': 'open', 'initialStateId': 'open'}", "{'initialStateId': 'open'}");
        assertConverted(DOOR, "{'currentState': 'open'}", "{'initialStateId': 'open'}");
        assertConverted(DOOR, "{'currentState': 'Open', 'initialStateId': 'open'}", "{'initialStateId': 'open'}");
        assertConverted(DOOR, "{'currentState': null, 'initialStateId': 'Open'}", "{'initialStateId': 'open'}");
        assertConverted(DOOR, "{'currentState': null}", "{}");
        // A deleted state is still reported by nothing and shown as the first one.
        assertConverted(DOOR, "{'currentState': 'deleted'}", "{'initialStateId': 'deleted'}");
    }

    @Test
    void olderTriggersBecomeEmittersAndListeners() {
        assertConverted(PLAIN, "{'firesTriggerId': 'go', 'movement': {'pattern': 'push_once'}, 'interaction': {'type': 'trigger', 'triggerId': 'x'}}",
                "{'emitter': {'triggerId': 'go', 'condition': 'on_pushed'}, 'movement': {'pattern': 'push_once'}, 'interaction': {'type': 'trigger', 'triggerId': 'x'}}");
        assertConverted(PLAIN, "{'firesTriggerId': 'go', 'interaction': {'type': 'collect'}}",
                "{'emitter': {'triggerId': 'go', 'condition': 'on_collected'}, 'interaction': {'type': 'collect'}}");
        assertConverted(PLAIN, "{'respondsToTriggerId': 'go', 'visible': false}", "{'listener': {'triggerId': 'go'}, 'visible': false}");
        assertConverted(PLAIN, "{'firesTriggerId': '', 'respondsToTriggerId': null}", "{}");
        assertConverted(PLAIN, "{'interaction': {'type': 'toggle_state', 'triggerId': 'x'}}", "{'interaction': {'type': 'talk', 'triggerId': 'x'}}");
    }

    @Test
    void destructibilityIsStoredAndObjectsOfTheTileLoseTheirIgnoredReset() {
        long map = map(object("o1", BUSH, "{'resetBehavior': 'on_respawn', 'resetOverride': 'never'}")
                + "," + object("o2", PLAIN, "{'resetBehavior': 'on_respawn'}"), "[]");
        run();
        assertJson(properties(map, 0), "{'resetOverride': 'never'}");
        assertJson(properties(map, 1), "{'resetBehavior': 'on_respawn'}");
        assertJson(reactions(), "{'destructible': true, 'defeatStateId': null, 'hitPoints': 2, 'responses': [{'contactTag': 'blade', 'type': 'damage'}]}");
    }

    @Test
    void tilesWithoutDamageAreNotDestructibleAndStoredSettingsStay() {
        jdbc.update("DELETE FROM object_type");
        tileset("""
                [{'id': 'a', 'tiles': ['0,0'], 'metadata': {'tileOverrides': {
                  '1': {'contactReactions': {'hitPoints': 1, 'responses': [{'contactTag': 'a', 'type': 'destroy'}]}},
                  '2': {'contactReactions': {'destructible': false, 'hitPoints': 1, 'responses': [{'contactTag': 'a', 'type': 'damage'}]}},
                  '3': {'contactReactions': null}, '4': {}}}}]""");
        run();
        assertJson(jdbc.queryForObject("SELECT (editor_groups #> '{0,metadata,tileOverrides}')::text FROM tileset", String.class), """
                {'1': {'contactReactions': {'destructible': false, 'hitPoints': 1, 'responses': [{'contactTag': 'a', 'type': 'destroy'}]}},
                 '2': {'contactReactions': {'destructible': false, 'hitPoints': 1, 'responses': [{'contactTag': 'a', 'type': 'damage'}]}},
                 '3': {'contactReactions': null}, '4': {}}""");
    }

    @Test
    void currentDataAndEmptyMapsStayAsTheyAre() {
        String current = object("o1", DOOR, """
                {'initialStateId': 'open', 'transitionRule': %s, 'interaction': null, 'movement': null, 'resetBehavior': 'never',
                 'emitter': {'triggerId': 'a', 'condition': 'on_state_change'}, 'listener': {'triggerId': 'b', 'targetStateId': 'open'}}""".formatted(KEY));
        String phases = """
                [{'phaseId': 'p1', 'enemies': {'added': [], 'changed': [], 'removed': []}, 'objects': {'added': [], 'removed': [], 'changed': [
                  {'id': 'o1', 'fields': {'x': 2, 'y': 2, 'properties': {'initialStateId': 'open', 'listener': null, 'transitionRule': null}}}]}}]""";
        long map = map(current, phases);
        long empty = map("", "[]");
        String before = maps();
        run();
        assertThat(maps()).isEqualTo(before);
        assertThat(List.of(version(map), version(empty))).containsExactly(0L, 0L);
    }

    @Test
    void phasesChangeTheConvertedSettings() {
        String rules = "{'t1': %1$s, 't2': %1$s}";
        long map = map(object("o1", DOOR, "{'currentState': 'closed', 'initialStateId': 'closed', 'transitionRules': %s}".formatted(rules.formatted(KEY)))
                        + "," + object("o2", PLAIN, "{'currentState': null}"), """
                [{'phaseId': 'p2', 'objects': {'added': [], 'removed': [], 'changed': [{'id': 'o1', 'fields': {'properties': {'transitionRules': null}}}]}},
                 {'phaseId': 'p1', 'objects': {'removed': ['o2'], 'added': [%s], 'changed': [{'id': 'o1', 'fields': {'x': 3, 'y': 3, 'properties':
                   {'currentState': 'open', 'initialStateId': 'open', 'dialogue': 'Hi', 'transitionRules': %s}}}]}}]"""
                .formatted(object("o3", BUSH, "{'currentState': null, 'resetBehavior': 'never'}"), rules.formatted("{'condition': 'on_touched'}")));
        run();
        assertJson(properties(map, 0), "{'initialStateId': 'closed', 'transitionRule': %s}".formatted(KEY));
        assertJson(phases(map), """
                [{'phaseId': 'p2', 'objects': {'added': [], 'removed': [], 'changed': [{'id': 'o1', 'fields': {'properties': {'transitionRule': null}}}]}},
                 {'phaseId': 'p1', 'objects': {'removed': ['o2'], 'added': [%s], 'changed': [{'id': 'o1', 'fields': {'x': 3, 'y': 3, 'properties':
                   {'initialStateId': 'open', 'dialogue': 'Hi', 'transitionRule': {'condition': 'on_touched'}}}}]}}]""".formatted(object("o3", BUSH, "{}")));
        assertThat(version(map)).isEqualTo(1);
    }

    @Test
    void aPhaseKeepsNoChangeThatHasNoEffectAnymore() {
        long map = map(object("o1", BUSH, "{}"), """
                [{'phaseId': 'p1', 'objects': {'added': [], 'removed': [], 'changed': [{'id': 'o1', 'fields': {'properties': {'resetBehavior': 'on_respawn'}}}]}}]""");
        run();
        assertJson(phases(map), "[{'phaseId': 'p1', 'objects': {'added': [], 'removed': [], 'changed': []}}]");
    }

    @Test
    void conflictsNameTheObjectAndChangeNothing() {
        assertFails(DOOR, "{'transitionRules': {'t1': %s}}".formatted(KEY), "no rule for some transitions");
        assertFails(DOOR, "{'transitionRules': {'t1': %s, 't2': {'condition': 'on_interact'}}}".formatted(KEY), "different rules");
        assertFails(MISSING, "{'transitionRules': {'t1': %s}}".formatted(KEY), "object type of its transitionRules is missing");
        assertFails(DOOR, "{'currentState': 'open', 'initialStateId': 'closed'}", "currentState and initialStateId differ");
        assertFails(DOOR, "{'listener': {'triggerId': 'a', 'targetStateId': 'Open'}}", "name of a state");
        assertFails(PLAIN, "{'interaction': {'type': 'toggle_state', 'targetState': 'on'}}", "toggle_state with a target state");
        assertFails(PLAIN, "{'dialogue': 'Hi', 'interaction': {'type': 'toggle_state'}}", "with a text");
        assertFails(PLAIN, "{'firesTriggerId': 'a', 'emitter': {'triggerId': 'b', 'condition': 'on_touched'}}", "firesTriggerId and an emitter");
        assertFails(PLAIN, "{'firesTriggerId': 'a'}", "no single condition");
        assertFails(PLAIN, "{'firesTriggerId': 'a', 'interaction': {'type': 'collect', 'triggerId': 'b'}}", "interaction conflict");
        assertFails(PLAIN, "{'respondsToTriggerId': 'a', 'listener': {'triggerId': 'b'}}", "respondsToTriggerId and a listener");
        assertFails(DOOR, "{'respondsToTriggerId': 'a'}", "with states or without a type");
    }

    @Test
    void conflictsInAPhaseNameThePhase() {
        long map = map(object("o1", DOOR, "{}"), """
                [{'phaseId': 'p1', 'objects': {'added': [], 'removed': [], 'changed': [{'id': 'o1', 'fields': {'properties': {'transitionRules': {'t1': %s}}}}]}}]""".formatted(KEY));
        assertThatThrownBy(this::run).hasMessageContaining("game_map %d, object o1 in phase p1".formatted(map));
    }

    @Test
    void visualStatesOfObjectTypesAreOnlyRemovedIfTheyAreEmpty() {
        jdbc.update("UPDATE object_type SET config = config || ?::jsonb WHERE id = ?::uuid", json("{'states': [{'name': 'lit', 'tileIndex': 1}]}"), PLAIN);
        assertThatThrownBy(this::run).hasMessageContaining("object_type " + PLAIN);

        jdbc.update("UPDATE object_type SET config = config || ?::jsonb WHERE id = ?::uuid", json("{'states': [], 'defaultState': null}"), PLAIN);
        run();
        assertJson(jdbc.queryForObject("SELECT config::text FROM object_type WHERE id = ?::uuid", String.class, PLAIN),
                "{'visual': {'tileIndex': 0}, 'defaultSolid': true}");
    }

    private void assertConverted(String type, String before, String after) {
        long map = map(object("o1", type, before), "[]");
        // Runs again for every case.
        jdbc.update("DELETE FROM flyway_schema_history WHERE version = '42'");
        run();
        assertJson(properties(map, 0), after);
        assertThat(version(map)).isEqualTo(1);
    }

    private void assertFails(String type, String properties, String problem) {
        long map = map(object("o1", type, properties), "[]");
        String before = maps();
        String reactions = reactions();
        assertThatThrownBy(this::run).hasMessageContaining("game_map %d, object o1".formatted(map)).hasMessageContaining(problem);
        assertThat(maps()).isEqualTo(before);
        assertThat(reactions()).isEqualTo(reactions);
        jdbc.update("DELETE FROM game_map");
    }

    private void run() {
        Flyway.configure().dataSource(dataSource).target("42").load().migrate();
    }

    private String properties(long map, int index) {
        return jdbc.queryForObject("SELECT (objects -> ? -> 'properties')::text FROM game_map WHERE id = ?", String.class, index, map);
    }

    private String phases(long map) {
        return jdbc.queryForObject("SELECT phases::text FROM game_map WHERE id = ?", String.class, map);
    }

    private long version(long map) {
        return jdbc.queryForObject("SELECT version FROM game_map WHERE id = ?", Long.class, map);
    }

    private String maps() {
        return jdbc.queryForObject("SELECT string_agg(objects::text || phases::text || version, ' ' ORDER BY id) FROM game_map", String.class);
    }

    private String reactions() {
        return jdbc.queryForObject("SELECT (editor_groups #> '{1,metadata,tileOverrides,4,contactReactions}')::text FROM tileset", String.class);
    }

    private void assertJson(String actual, String expected) {
        assertThat(actual).isEqualTo(jdbc.queryForObject("SELECT (?::jsonb)::text", String.class, json(expected)));
    }

    private static String object(String id, String type, String properties) {
        return "{'id': '%s', 'objectTypeId': '%s', 'x': 1, 'y': 1, 'properties': %s}".formatted(id, type, properties);
    }

    private long map(String objects, String phases) {
        return jdbc.queryForObject("""
                INSERT INTO game_map (project_id, name, width, height, tile_width, tile_height, layers, objects, phases)
                VALUES (1, 'Map', 5, 5, 16, 16, '[]'::jsonb, ?::jsonb, ?::jsonb) RETURNING id""", Long.class, json("[" + objects + "]"), json(phases));
    }

    private void tileset(String groups) {
        jdbc.update("DELETE FROM tileset");
        jdbc.update("""
                INSERT INTO tileset (id, project_id, name, image_url, asset_type, tile_width, tile_height, columns, rows,
                                     margin, spacing, type, editor_groups, tile_map)
                VALUES (1, 1, 'Tiles', '/a.png', 'ENVIRONMENT', 16, 16, 16, 2, 0, 0, 'object', ?::jsonb, '{}'::jsonb)""", json(groups));
    }

    /** The JSON of the tests has single quotes. */
    private static String json(String text) {
        return text.replace('\'', '"');
    }
}
