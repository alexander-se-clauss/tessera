package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Collections;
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

/** Runs migration V44 on stored dialogs. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class DialogRequestsMigrationTest {
    private static final String KEY = "{\"itemType\": \"small_key\", \"amount\": 1, \"action\": \"check\"}";
    private static final String PRICE = "{\"itemType\": \"rupee\", \"amount\": 3, \"action\": \"handover\"}";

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
        // V42 and V43 belong to other tickets and do not change the events.
        Flyway.configure().dataSource(dataSource).target("41").load().migrate();
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");
        // Events are not part of the story phases of a map.
        jdbc.update("""
                INSERT INTO game_map (id, project_id, name, width, height, tile_width, tile_height, layers, objects, phases)
                VALUES (1, 1, 'Town', 5, 4, 16, 16, '[]', '[]',
                        '[{"phaseId": "a", "objects": {"added": [], "changed": [{"id": "b", "fields": {"properties": null}}], "removed": []}}]')
                """);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "\"cost\": 5 | \"requests\": [{\"itemType\": \"rupee\", \"amount\": 5, \"action\": \"handover\"}]",
            "\"requires\": {\"itemId\": \"gone\"} | \"requests\": [{\"itemType\": \"equipment\", \"itemId\": \"gone\", \"amount\": 1, \"action\": \"check\"}]",
            "\"requires\": {\"minRupees\": 9} | \"requests\": [{\"itemType\": \"rupee\", \"amount\": 9, \"action\": \"check\"}]",
            "\"requires\": {\"checkpointId\": 7} | \"checkpointId\": 7",
            "\"requires\": {\"checkpointId\": 7}, \"requests\": [" + KEY + "] | \"checkpointId\": 7, \"requests\": [" + KEY + "]",
            "\"requires\": {\"minRupees\": 9}, \"requests\": null | \"requests\": [{\"itemType\": \"rupee\", \"amount\": 9, \"action\": \"check\"}]",
            "\"requires\": {\"itemId\": null, \"checkpointId\": null, \"minRupees\": 0}, \"cost\": 0 |",
            "\"requires\": null, \"cost\": null |",
            "\"requires\": {} |",
            // All together, in the order of the game before.
            """
            "cost": 5, "requests": [{"itemType": "small_key", "amount": 1, "action": "check"}, {"itemType": "small_key", "amount": 1, "action": "handover"}], \
            "requires": {"itemId": "bow", "minRupees": 20, "checkpointId": 7} \
            | \
            "checkpointId": 7, "requests": [{"itemType": "equipment", "itemId": "bow", "amount": 1, "action": "check"}, \
            {"itemType": "rupee", "amount": 20, "action": "check"}, {"itemType": "rupee", "amount": 5, "action": "handover"}, \
            {"itemType": "small_key", "amount": 1, "action": "check"}, {"itemType": "small_key", "amount": 1, "action": "handover"}] \
            """,
    })
    void olderFieldsOfStepsAndAnswersMoveIntoTheList(String older, String expected) {
        insert(1, dialog(older));
        var before = events();

        migrate();

        before.getFirst().put("properties", normalized(dialog(expected)));
        assertThat(events()).isEqualTo(before);
        DialogValidation.validate(read(properties(1)));
    }

    @Test
    void currentDialogsAndOtherEventsStayAsTheyAre() {
        insert(1, dialog("\"checkpointId\": 7, \"requests\": [%s, %s]".formatted(KEY, PRICE)));
        insert(2, "{\"text\": \"Hello\"}");
        insert(3, "{\"text\": \"Hello\", \"dialog\": null, \"cost\": 5}");
        // These were not played before, and the editor can repair or remove them.
        insert(4, "{\"dialog\": \"old\"}");
        insert(5, "{\"dialog\": {\"entryId\": \"a\", \"nodes\": [null, \"cost\", {\"id\": \"b\", \"choices\": [null, 5], \"rewards\": null}]}}");
        insert(6, "{\"dialog\": {\"entryId\": \"a\", \"nodes\": []}}");
        insert(7, "{\"dialog\": {\"entryId\": \"a\", \"nodes\": [{\"id\": \"a\", \"text\": \"Swap?\", \"requests\": [%s], \"rewards\": [{\"itemType\": \"heart\", \"amount\": 1}]}]}}".formatted(PRICE));
        var events = events();
        var maps = jdbc.queryForList("SELECT id, version, objects::text, phases::text FROM game_map");

        migrate();

        assertThat(events()).isEqualTo(events);
        assertThat(jdbc.queryForList("SELECT id, version, objects::text, phases::text FROM game_map")).isEqualTo(maps);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "\"cost\": 5, \"requests\": [" + PRICE + "] | two ways",
            "\"cost\": -1 | whole number",
            "\"cost\": 1.5 | whole number",
            "\"cost\": \"5\" | whole number",
            "\"requires\": {\"minRupees\": 10000} | whole number",
            "\"requires\": {\"itemId\": \" \"} | required item",
            "\"requires\": {\"checkpointId\": \"well\"} | required checkpoint",
            "\"requires\": {\"level\": 5} | unknown form",
            "\"requires\": [] | unknown form",
            "\"cost\": 5, \"requests\": {} | not a list",
            "\"rewards\": [{\"itemType\": \"rupee\", \"amount\": 5}], \"nextId\": \"end\" | where the dialog ends",
            "\"rewards\": [{\"itemType\": \"rupee\", \"amount\": 5}], \"requires\": {\"checkpointId\": 7} | but not both",
            "\"rewards\": [{\"itemType\": \"rupee\", \"amount\": 5}], \"requires\": {\"minRupees\": 7} | but not both",
            "\"rewards\": [{\"itemType\": \"rupee\", \"amount\": 5}], \"requests\": [" + KEY + "] | but not both",
    })
    void aDialogThatCannotBeConvertedStopsTheMigrationAndChangesNothing(String older, String message) {
        rejects(dialog(older), "map_event 27 \"Event 27\" on map 1, dialog step 1: ", message);
    }

    @Test
    void namesTheAnswerThatChargesTwice() {
        rejects(dialog(null).replace("\"label\": \"Go\"", "\"label\": \"Go\", \"cost\": 5, \"requests\": [%s]".formatted(PRICE)),
                "map_event 27 \"Event 27\" on map 1, dialog step 2, answer 1: ", "two ways");
    }

    @Test
    void findsAnAnswerWithARewardNextToOneWithACheck() {
        rejects(dialog(null).replace("\"label\": \"Go\"", "\"label\": \"Go\", \"rewards\": [{\"itemType\": \"rupee\", \"amount\": 5}]}, {\"id\": \"z\", \"label\": \"Show\", \"requires\": {\"itemId\": \"bow\"}"),
                "dialog step 2: ", "but not both");
    }

    @Test
    void theListHasAtMostTwentyEntriesWithTheOlderFields() {
        insert(1, dialog("\"cost\": 5, \"requests\": [%s]".formatted(String.join(",", Collections.nCopies(19, KEY)))));
        rejects(dialog("\"cost\": 5, \"requests\": [%s]".formatted(String.join(",", Collections.nCopies(20, KEY)))), "map_event 27", "more than 20 requests");
    }

    private void rejects(String properties, String... messages) {
        insert(2, dialog("\"cost\": 5"));
        insert(27, properties);
        var before = events();

        assertThatThrownBy(this::migrate).hasMessageContainingAll(messages).hasMessageNotContaining("map_event 2 ");

        assertThat(events()).isEqualTo(before);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history WHERE version = '44' AND success", Long.class)).isZero();
    }

    /** The first step has the values, and so does the second answer of the second one, unless they have a reward. */
    private static String dialog(String values) {
        String exchange = values == null ? "" : ", " + values;
        return """
                {"text": "Old", "oneTime": true, "dialog": {"entryId": "a", "nodes": [
                  {"id": "a", "text": "Hi"%s},
                  {"id": "b", "text": "Which?", "choices": [{"id": "x", "label": "Go"}, {"id": "y", "label": "Stay", "fromPhase": "standard"%s}]},
                  {"id": "end", "text": "Bye"}]}}
                """.formatted(exchange, exchange.contains("rewards") ? "" : exchange);
    }

    private void migrate() {
        Flyway.configure().dataSource(dataSource).target("44").load().migrate();
    }

    private void insert(long id, String properties) {
        jdbc.update("""
                INSERT INTO map_event (id, map_id, name, x, y, type, icon_tile, properties, updated_at)
                VALUES (?, 1, ?, 1, 2, 'MESSAGE', '{"tilesetId": 1, "tileIndex": 2}', ?::jsonb, '2026-01-01')
                """, id, "Event " + id, properties);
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

    private static Map<String, Object> read(String json) {
        try {
            return new ObjectMapper().readValue(json, new TypeReference<>() {
            });
        } catch (Exception exception) {
            throw new AssertionError(exception);
        }
    }
}
