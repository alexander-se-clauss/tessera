package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Runs migration V54 on placed objects and story phases. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class ObjectSettingsMigrationTest {
    private static final String LOOT = "'interaction': {'type': 'collect', 'lootType': 'rupee', 'triggerId': 'go'}";
    private static final String LOOT_ONLY = "'interaction': {'type': 'collect', 'lootType': 'rupee'}";
    private static final String PUSH = "'movement': {'pattern': 'push_once'}";

    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        jdbc = new JdbcTemplate(MigrationDatabase.at("53"));
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name, story) VALUES (1, 1, 'One', ?::jsonb)",
                json("{'revision': 1, 'phases': [{'id': 'p1', 'name': 'One'}, {'id': 'p2', 'name': 'Two'}]}"));
    }

    @Test
    void convertsWhatIsExactlyTheSame() {
        long map = map(String.join(",",
                object("o1", "{'visible': null, 'movement': null, 'dialogue': 'Hi'}"),
                object("o2", "{'visible': true}"),
                object("o3", "{'visible': false, 'listener': {'triggerId': 'a', 'spawns': true}}"),
                object("o4", "{" + LOOT + ", 'emitter': null, 'movement': null}"),
                object("o5", "{" + PUSH + ", 'interaction': {'type': 'talk', 'triggerId': 'go'}}"),
                object("o6", "{'interaction': {'type': 'talk', 'triggerId': ''}, 'emitter': {'triggerId': 'x', 'condition': 'on_touched'}}"),
                object("o7", "{'movement': {'pattern': 'push_infinite', 'speed': null}}")), "[]");

        run();

        assertJson("objects", map, "[" + String.join(",",
                object("o1", "{'movement': null, 'dialogue': 'Hi'}"),
                object("o2", "{}"),
                object("o3", "{'listener': {'triggerId': 'a', 'spawns': true}}"),
                object("o4", "{" + LOOT_ONLY + ", 'emitter': {'triggerId': 'go', 'condition': 'on_collected'}, 'movement': null}"),
                object("o5", "{" + PUSH + ", 'interaction': {'type': 'talk'}, 'emitter': {'triggerId': 'go', 'condition': 'on_pushed'}}"),
                object("o6", "{'interaction': {'type': 'talk'}, 'emitter': {'triggerId': 'x', 'condition': 'on_touched'}}"),
                object("o7", "{'movement': {'pattern': 'push_infinite'}}")) + "]");
        assertThat(version(map)).isEqualTo(1);
    }

    @Test
    void currentObjectsStayAsTheyAre() {
        String objects = object("o1", "{" + PUSH + ", 'interaction': {'type': 'trigger', 'triggerId': 'go'}, "
                + "'transitionRule': {'condition': 'on_trigger', 'requirement': {'item': 'small_key', 'consume': true}}}");
        String phases = "[" + changed("p1", "o1", "{'properties': {'solidOverride': true, 'emitter': null}}") + "]";
        long map = map(objects, phases);

        run();

        assertJson("objects", map, "[" + objects + "]");
        assertJson("phases", map, phases);
        assertThat(version(map)).isZero();
    }

    @Test
    void phasesChangeTheConvertedSettings() {
        long map = map(object("o1", "{" + LOOT + "}") + "," + object("o2", "{}"), "["
                + changed("p2", "o1", "{'properties': {'interaction': null}}") + ","
                + "{'phaseId': 'p1', 'objects': {'added': [" + object("o3", "{" + LOOT + ", 'visible': null}") + "], 'removed': [], 'changed': ["
                + "{'id': 'o1', 'fields': {'x': 3, 'y': 2, 'properties': {'visible': true, 'interaction': {'type': 'collect', 'triggerId': 'other'}}}},"
                + "{'id': 'o2', 'fields': {'properties': {'visible': true}}}]}}]");

        run();

        assertJson("phases", map, "["
                + changed("p2", "o1", "{'properties': {'interaction': null, 'emitter': null}}") + ","
                + "{'phaseId': 'p1', 'objects': {'added': [" + object("o3", "{" + LOOT_ONLY + ", 'emitter': {'triggerId': 'go', 'condition': 'on_collected'}}")
                + "], 'removed': [], 'changed': [{'id': 'o1', 'fields': {'x': 3, 'y': 2, 'properties': {'interaction': {'type': 'collect'}, "
                + "'emitter': {'triggerId': 'other', 'condition': 'on_collected'}}}}]}}]");
    }

    @Test
    void anythingElseNamesMapAndObjectAndChangesNothing() {
        assertFails("{'movement': {'pattern': 'patrol', 'speed': 2}}", "its movement \"patrol\" has no effect");
        assertFails("{'movement': {'pattern': 'bounce'}}", "its movement \"bounce\" has no effect");
        assertFails("{'movement': {'pattern': 'push_once', 'direction': 'any'}}", "its movement has settings without an effect: {\"direction\": \"any\"}");
        assertFails("{'visible': false}", "it is hidden (visible), but does not spawn");
        assertFails("{'visible': false, 'listener': {'triggerId': 'a'}}", "it is hidden (visible), but does not spawn");
        assertFails("{" + LOOT + ", " + PUSH + "}", "the trigger \"go\" of its interaction has no single condition for an emitter");
        assertFails("{'interaction': {'type': 'talk', 'triggerId': 'go'}}", "the trigger \"go\" of its interaction has no single condition for an emitter");
        assertFails("{" + LOOT + ", 'emitter': {'triggerId': 'go', 'condition': 'on_collected'}}", "it has an emitter and the trigger \"go\" of its interaction");
    }

    @Test
    void aProblemInAPhaseNamesThePhase() {
        long hidden = map(object("o1", "{'visible': false, 'listener': {'triggerId': 'a', 'spawns': true}}"),
                "[" + changed("p1", "o1", "{'properties': {'listener': null}}") + "]");
        assertThatThrownBy(this::run).hasMessageContaining("game_map %d, object o1 in phase p1: it is hidden".formatted(hidden));
        jdbc.update("DELETE FROM game_map");

        long missing = map("", "[" + changed("p2", "o9", "{'properties': {'movement': {'pattern': 'patrol'}}}") + "]");
        assertThatThrownBy(this::run).hasMessageContaining("game_map %d, object o9 in phase p2: it is changed, but earlier phases do not have it".formatted(missing));
    }

    private void assertFails(String properties, String problem) {
        map(object("fine", "{'visible': null}"), "[]");
        long map = map(object("o1", properties), "[]");
        String before = everything();
        assertThatThrownBy(this::run).hasMessageContaining("game_map %d, object o1: %s".formatted(map, problem));
        assertThat(everything()).isEqualTo(before);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history WHERE version = '54' AND success", Long.class)).isZero();
        jdbc.update("DELETE FROM game_map");
    }

    private void run() {
        MigrationDatabase.migrate(jdbc.getDataSource(), "54");
    }

    private String everything() {
        return jdbc.queryForObject("SELECT string_agg(objects::text || phases::text || version, ' ' ORDER BY id) FROM game_map", String.class);
    }

    private long version(long map) {
        return jdbc.queryForObject("SELECT version FROM game_map WHERE id = ?", Long.class, map);
    }

    private void assertJson(String column, long map, String expected) {
        String actual = jdbc.queryForObject("SELECT " + column + "::text FROM game_map WHERE id = ?", String.class, map);
        assertThat(actual).isEqualTo(jdbc.queryForObject("SELECT ?::jsonb::text", String.class, json(expected)));
    }

    private static String object(String id, String properties) {
        return "{'id': '%s', 'objectTypeId': 't', 'x': 1, 'y': 1, 'properties': %s}".formatted(id, properties);
    }

    private static String changed(String phase, String id, String fields) {
        return "{'phaseId': '%s', 'objects': {'added': [], 'removed': [], 'changed': [{'id': '%s', 'fields': %s}]}}".formatted(phase, id, fields);
    }

    private static String json(String text) {
        return text.replace('\'', '"');
    }

    private long map(String objects, String phases) {
        return jdbc.queryForObject("""
                INSERT INTO game_map (project_id, name, width, height, tile_width, tile_height, layers, objects, phases)
                VALUES (1, 'Map', 5, 5, 16, 16, '[]'::jsonb, ?::jsonb, ?::jsonb) RETURNING id""", Long.class, json("[" + objects + "]"), json(phases));
    }
}
