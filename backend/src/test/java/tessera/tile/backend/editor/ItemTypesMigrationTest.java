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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Runs migration V45 on stored items. The project has the items "sword" and "item-c78a8582". Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class ItemTypesMigrationTest {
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
        Flyway.configure().dataSource(dataSource).target("44?").load().migrate();
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("""
                INSERT INTO project (id, owner_id, name, equipment) VALUES
                (1, 1, 'One', '{"revision": 1, "items": [{"id": "sword"}, {"id": "item-c78a8582"}], "actionSets": []}'), (2, 1, 'No items', NULL)
                """);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "'key'         | small_key", "'smallkey'     | small_key", "'dungeon_key' | small_key", "'Dungeon Key' | small_key", "'small-key' | small_key",
            "'bosskey'     | boss_key",  "' Boss  Key '  | boss_key",  "'rubie'       | rupee",     "'RUPEES'      | rupee",
            "'heart_piece' | heart",     "'Heart-Piece'  | heart",     "'heartpiece'  | heart",     "'heart container' | heart_container",
    })
    void anOtherNameOfATypeBecomesTheCurrentOneEverywhere(String alias, String type) {
        String loot = "{\"interaction\": {\"type\": \"collect\", \"lootType\": \"%s\", \"lootAmount\": 2}}";
        String rule = "{\"transitionRule\": {\"condition\": \"on_interact\", \"requirement\": {\"item\": \"%s\", \"consume\": true}}}";
        String needed = "{\"interaction\": {\"type\": \"item\", \"itemType\": \"%s\", \"amount\": 2, \"triggerId\": \"go\"}, \"oneTime\": true}";
        map(1, 1, objects(loot.formatted(alias), rule.formatted(alias)), "[]");
        event(1, "TRIGGER", needed.formatted(alias));

        migrate();

        assertThat(objects(1)).isEqualTo(normalized(objects(loot.formatted(type), rule.formatted(type))));
        assertThat(properties(1)).isEqualTo(normalized(needed.formatted(type)));
        assertThat(jdbc.queryForObject("SELECT version FROM game_map WHERE id = 1", Long.class)).isEqualTo(1);
    }

    @ParameterizedTest
    @CsvSource({"sword, equipment", "item-c78a8582, equipment", "rubie, custom", "smallkey, custom", "Sword, custom", "gone, custom"})
    void onlyACustomItemWithTheIdOfAProjectItemBecomesEquipmentAndNoIdChanges(String id, String type) {
        String loot = "{\"interaction\": {\"type\": \"collect\", \"lootType\": \"%s\", \"itemId\": \"%s\", \"lootAmount\": 1}}";
        String rule = "{\"transitionRule\": {\"condition\": \"on_touched\", \"requirement\": {\"item\": \"%s\", \"itemId\": \"%s\", \"consume\": false}}}";
        String needed = "{\"interaction\": {\"type\": \"item\", \"itemType\": \"%s\", \"itemId\": \"%s\"}}";
        String dialog = """
                {"text": "", "dialog": {"entryId": "a", "nodes": [
                  {"id": "a", "text": "Hi", "rewards": [{"itemType": "rupee", "amount": 5}, {"itemType": "%1$s", "itemId": "%2$s", "amount": 1}],
                   "requests": [{"itemType": "%1$s", "itemId": "%2$s", "amount": 1, "action": "check"}]},
                  {"id": "b", "text": "Well?", "choices": [{"id": "x", "label": "No"}, {"id": "y", "label": "Yes",
                   "requests": [{"itemType": "%1$s", "itemId": "%2$s", "amount": 1, "action": "handover"}],
                   "rewards": [{"itemType": "%1$s", "itemId": "%2$s", "amount": 1}]}]}]}}
                """;
        map(1, 1, objects(loot.formatted("custom", id), rule.formatted("custom", id)), "[]");
        event(1, "TRIGGER", needed.formatted("custom", id));
        event(2, "MESSAGE", dialog.formatted("custom", id));

        migrate();

        assertThat(objects(1)).isEqualTo(normalized(objects(loot.formatted(type, id), rule.formatted(type, id))));
        assertThat(properties(1)).isEqualTo(normalized(needed.formatted(type, id)));
        assertThat(properties(2)).isEqualTo(normalized(dialog.formatted(type, id)));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "\"itemType\": \"rubie\", \"amount\": 3                          | \"lootType\": \"rupee\", \"lootAmount\": 3",
            "\"itemType\": \"custom\", \"itemId\": \"sword\"                 | \"lootType\": \"equipment\", \"itemId\": \"sword\"",
            "\"lootType\": \"rupee\", \"amount\": 3                          | \"lootType\": \"rupee\", \"lootAmount\": 3",
            "\"lootType\": \"rupee\", \"itemType\": \"rupees\", \"lootAmount\": 3, \"amount\": 3 | \"lootType\": \"rupee\", \"lootAmount\": 3",
            "\"lootType\": null, \"itemType\": \"heart\", \"lootAmount\": null, \"amount\": 2    | \"lootType\": \"heart\", \"lootAmount\": 2",
    })
    void theOlderFieldsOfLootBecomeTheCurrentOnes(String older, String current) {
        map(1, 1, objects("{\"interaction\": {\"type\": \"collect\", %s}}".formatted(older)), "[]");

        migrate();

        assertThat(objects(1)).isEqualTo(normalized(objects("{\"interaction\": {\"type\": \"collect\", %s}}".formatted(current))));
    }

    @Test
    void convertsWhatPhasesAddAndChange() {
        String phases = """
                [{"phaseId": "p", "enemies": {"added": [], "changed": [], "removed": []}, "objects": {"removed": ["r"],
                  "added": [{"id": "n", "x": 1, "properties": {"interaction": {"type": "collect", "lootType": "%1$s", "itemId": "sword"}}}],
                  "changed": [{"id": "o0", "fields": {"x": 2, "y": 1, "properties": {"visible": null, "interaction": {"type": "collect", "lootType": "%2$s"}}}},
                    {"id": "o1", "fields": {"properties": {"interaction": null, "transitionRule": {"condition": "on_interact", "requirement": {"item": "%1$s", "itemId": "sword", "consume": true}}}}},
                    {"id": "o2", "fields": {"properties": null}}, {"id": "o3", "fields": {"x": 1, "y": 1}}]}},
                 {"phaseId": "q", "objects": {"added": null}}]
                """;
        map(1, 1, objects("{}", "{}", "{}", "{}"), phases.formatted("custom", "rubie"));

        migrate();

        assertThat(jdbc.queryForObject("SELECT phases::text FROM game_map", String.class)).isEqualTo(normalized(phases.formatted("equipment", "rupee")));
        assertThat(objects(1)).isEqualTo(normalized(objects("{}", "{}", "{}", "{}")));
    }

    @Test
    void currentAndUnfinishedItemsStayAsTheyAre() {
        String loot = "{\"interaction\": {\"type\": \"collect\", %s}}";
        map(1, 1, objects("{}", "{\"interaction\": null, \"transitionRule\": null}", "{\"transitionRule\": {\"condition\": \"on_trigger\"}}",
                loot.formatted("\"lootType\": \"equipment\", \"itemId\": \"gone\", \"lootAmount\": 5"), loot.formatted("\"lootType\": \"custom\", \"lootAmount\": 5"),
                loot.formatted("\"lootType\": \"equipment\""), loot.formatted("\"lootType\": null"), loot.formatted("\"triggerId\": \"go\""),
                "{\"interaction\": {\"type\": \"talk\"}, \"dialogue\": \"rubie\"}"), "[]");
        // The ID is only that of an item in another project.
        map(2, 2, objects(loot.formatted("\"lootType\": \"custom\", \"itemId\": \"sword\"")), "[]");
        event(1, "TRIGGER", "{}");
        event(2, "TRIGGER", "{\"interaction\": {\"type\": \"trigger\", \"triggerId\": \"key\"}}");
        event(3, "TRIGGER", "{\"interaction\": {\"type\": \"item\"}}");
        event(4, "MESSAGE", "{\"text\": \"rubie\"}");
        event(5, "MESSAGE", "{\"text\": \"\", \"dialog\": {\"entryId\": \"a\", \"nodes\": [{\"id\": \"a\", \"text\": \"Hi\", \"rewards\": [{\"itemType\": \"custom\", \"itemId\": \"herb\", \"amount\": 3}]}]}}");
        var before = everything();

        migrate();

        assertThat(everything()).isEqualTo(before);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "\"lootType\": \"mystery\"                                    | the item type \"mystery\" is unknown",
            "\"lootType\": \"\"                                           | the item type \"\" is unknown",
            "\"lootType\": \"rupee\", \"itemType\": \"heart\"             | lootType and itemType of its loot differ",
            "\"lootType\": \"rupee\", \"lootAmount\": 1, \"amount\": 2    | lootAmount and amount of its loot differ",
    })
    void unclearLootStopsTheMigrationAndChangesNothing(String loot, String problem) {
        map(1, 1, objects("{\"interaction\": {\"type\": \"collect\", \"lootType\": \"rubie\"}}"), "[]");
        map(30, 1, objects("{\"interaction\": {\"type\": \"collect\", %s}}".formatted(loot)), "[]");

        assertStops("game_map 30, object o0: " + problem);
    }

    @Test
    void anUnknownRequiredItemOfAPhaseStopsTheMigration() {
        map(1, 1, objects("{}"), """
                [{"phaseId": "p", "objects": {"changed": [{"id": "o0", "fields": {"properties": {"transitionRule": {"requirement": {"item": "gem"}}}}}]}}]
                """);

        assertStops("game_map 1, object o0 in phase p: the item type \"gem\" is unknown");
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "TRIGGER | {\"interaction\": {\"type\": \"item\", \"itemType\": \"gem\"}} | the item type \"gem\" is unknown",
            "MESSAGE | {\"dialog\": {\"nodes\": [{\"rewards\": [{\"itemType\": \"rubie\", \"amount\": 1}]}]}} | the item type \"rubie\" is unknown",
            "MESSAGE | {\"dialog\": {\"nodes\": [{\"choices\": [{\"requests\": [{\"itemType\": \"custom\", \"itemId\": \"sword\", \"amount\": 2}]}]}]}} | the amount of the project item \"sword\" must be 1",
    })
    void anUnclearItemOfAnEventStopsTheMigrationAndChangesNothing(String type, String properties, String problem) {
        map(1, 1, objects("{\"interaction\": {\"type\": \"collect\", \"lootType\": \"rubie\"}}"), "[]");
        event(27, type, properties);

        assertStops("map_event 27 on map 1: " + problem);
    }

    private void assertStops(String problem) {
        var before = everything();
        assertThatThrownBy(this::migrate).hasMessageContaining(problem);
        assertThat(everything()).isEqualTo(before);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history WHERE version = '45' AND success", Long.class)).isZero();
    }

    private void migrate() {
        Flyway.configure().dataSource(dataSource).target("45").load().migrate();
    }

    /** Placed objects with the IDs "o0", "o1" and so on. */
    private static String objects(String... properties) {
        var result = new StringBuilder("[");
        for (int index = 0; index < properties.length; index += 1) {
            result.append(index == 0 ? "" : ", ").append("{\"id\": \"o%d\", \"x\": %d, \"y\": 0, \"properties\": %s}".formatted(index, index, properties[index]));
        }
        return result.append("]").toString();
    }

    private void map(long id, long projectId, String objects, String phases) {
        jdbc.update("""
                INSERT INTO game_map (id, project_id, name, width, height, tile_width, tile_height, layers, objects, phases, version)
                VALUES (?, ?, 'Town', 5, 4, 16, 16, '[]', ?::jsonb, ?::jsonb, 0)
                """, id, projectId, objects, phases);
    }

    private void event(long id, String type, String properties) {
        jdbc.update("INSERT INTO map_event (id, map_id, name, x, y, type, properties) VALUES (?, 1, 'Event', 1, 2, ?, ?::jsonb)", id, type, properties);
    }

    private List<Map<String, Object>> everything() {
        var rows = jdbc.queryForList("SELECT id, version, objects::text, phases::text, updated_at FROM game_map ORDER BY id");
        rows.addAll(jdbc.queryForList("SELECT id, type, properties::text, updated_at FROM map_event ORDER BY id"));
        return rows;
    }

    private String objects(long mapId) {
        return jdbc.queryForObject("SELECT objects::text FROM game_map WHERE id = ?", String.class, mapId);
    }

    private String properties(long eventId) {
        return jdbc.queryForObject("SELECT properties::text FROM map_event WHERE id = ?", String.class, eventId);
    }

    private String normalized(String json) {
        return jdbc.queryForObject("SELECT (?::jsonb)::text", String.class, json);
    }
}
