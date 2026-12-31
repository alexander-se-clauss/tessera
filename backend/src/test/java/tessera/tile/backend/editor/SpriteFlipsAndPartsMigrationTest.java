package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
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

/** Runs migration V47 on sprites with the former flip of a frame and held art of a step. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class SpriteFlipsAndPartsMigrationTest {
    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    private JdbcTemplate jdbc;

    @BeforeEach
    void createTheFormerTables() {
        var dataSource = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        jdbc = new JdbcTemplate(dataSource);
        jdbc.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
        // Without "?", Flyway fails while there is no such version.
        migrate("46?");
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");
    }

    @Test
    void turnsTheFlipOfFramesIntoFlipX() {
        sprite(1, """
                {"kind": "sprite", "category": "effect", "states": [
                    {"id": "a", "name": "walk_left", "frames": [{"col": 0, "flip": false}, {"col": 1, "flip": true, "flipY": true, "duration": 70}, {"col": 2}]},
                    {"id": "b", "name": "walk_right", "frames": [], "mirrorOf": "a"},
                    {"id": "c", "name": "idle", "frames": [
                        {"col": 3, "flip": true, "flipX": false}, {"col": 4, "flip": false, "flipX": true}, {"col": 5, "flip": true, "flipX": null}, {"col": 6, "flip": null}]},
                    {"id": "d", "name": "die", "frames": [{"col": 7, "flip": true, "placeX": -3, "parts": [
                        {"spriteId": 2, "frame": {"col": 8, "flip": true}, "offsetX": 1, "order": "back", "flip": true, "flipY": true},
                        {"spriteId": null, "frame": {"col": 9}, "order": "front", "flip": false}]}]}
                ]}""");
        migrate("47");

        assertMetadata(1, """
                {"kind": "sprite", "category": "effect", "states": [
                    {"id": "a", "name": "walk_left", "frames": [{"col": 0, "flipX": false}, {"col": 1, "flipX": true, "flipY": true, "duration": 70}, {"col": 2}]},
                    {"id": "b", "name": "walk_right", "frames": [], "mirrorOf": "a"},
                    {"id": "c", "name": "idle", "frames": [
                        {"col": 3, "flipX": false}, {"col": 4, "flipX": true}, {"col": 5, "flipX": true}, {"col": 6}]},
                    {"id": "d", "name": "die", "frames": [{"col": 7, "flipX": true, "placeX": -3, "parts": [
                        {"spriteId": 2, "frame": {"col": 8}, "offsetX": 1, "order": "back", "flip": true, "flipY": true},
                        {"spriteId": null, "frame": {"col": 9}, "order": "front", "flip": false}]}]}
                ]}""");
    }

    @Test
    void putsTheHeldArtBeforeTheOtherParts() {
        sprite(1, """
                {"actions": [
                    {"id": "swing", "name": "Swing", "sequences": {
                        "right": {"steps": [
                            {"id": "one", "duration": 80, "body": {"col": 0, "flip": true}, "flipBody": true, "bodyOffsetX": -4,
                             "held": {"spriteId": null, "frame": {"col": 1}, "offsetX": 12, "offsetY": -2, "order": "back", "flip": true, "flipY": true}},
                            {"id": "many", "duration": 90, "body": null, "held": {"spriteId": 2, "frame": {"col": 2, "flip": false}, "order": "front"},
                             "parts": [{"spriteId": 3, "order": "back", "frame": {"col": 3}}, {"spriteId": 4, "order": "front", "frame": {"col": 4}}]},
                            {"id": "rest", "duration": 90, "held": null, "parts": [{"spriteId": 3, "order": "back", "frame": {"col": 3}}]},
                            {"id": "none", "duration": 100, "body": null, "held": null}, {"id": "bare", "duration": 100}]},
                        "left": {"mirrorOf": "right"}, "up": {"steps": []}}},
                    {"id": "draft", "name": "Draft", "sequences": {}}
                ]}""");
        migrate("47");

        assertMetadata(1, """
                {"actions": [
                    {"id": "swing", "name": "Swing", "sequences": {
                        "right": {"steps": [
                            {"id": "one", "duration": 80, "body": {"col": 0}, "flipBody": true, "bodyOffsetX": -4, "parts": [
                                {"spriteId": null, "frame": {"col": 1}, "offsetX": 12, "offsetY": -2, "order": "back", "flip": true, "flipY": true}]},
                            {"id": "many", "duration": 90, "body": null, "parts": [{"spriteId": 2, "frame": {"col": 2}, "order": "front"},
                                {"spriteId": 3, "order": "back", "frame": {"col": 3}}, {"spriteId": 4, "order": "front", "frame": {"col": 4}}]},
                            {"id": "rest", "duration": 90, "parts": [{"spriteId": 3, "order": "back", "frame": {"col": 3}}]},
                            {"id": "none", "duration": 100, "body": null, "parts": []}, {"id": "bare", "duration": 100, "parts": []}]},
                        "left": {"mirrorOf": "right"}, "up": {"steps": []}}},
                    {"id": "draft", "name": "Draft", "sequences": {}}
                ]}""");
    }

    @Test
    void leavesCurrentAndMissingValuesAsTheyAre() {
        String current = """
                {"states": [{"id": "a", "frames": [{"col": 0, "flipX": true, "parts": []}, {"col": 1}]}], "actions": [{"id": "swing", "sequences": {
                    "up": {"steps": [{"id": "u", "body": {"col": 1}, "parts": [{"spriteId": 2, "frame": {"col": 1}, "flip": true}]}, {"id": "v", "parts": []}]}}}]}""";
        // States were never checked completely.
        String odd = """
                {"states": [null, 5, {"id": "a"}, {"id": "b", "frames": null}, {"id": "c", "frames": [null, 1]}], "actions": null}""";
        sprite(1, current);
        sprite(2, odd);
        sprite(3, "{}");
        sprite(4, "{\"states\": [], \"actions\": []}");
        migrate("47");

        assertMetadata(1, current);
        assertMetadata(2, odd);
        assertMetadata(3, "{}");
        assertMetadata(4, "{\"states\": [], \"actions\": []}");
        assertThat(jdbc.queryForObject("SELECT equipment IS NULL AND hud_settings IS NULL FROM project WHERE id = 1", Boolean.class)).isTrue();
    }

    @Test
    void removesTheFlipThatIconsNeverFollowed() {
        jdbc.update("UPDATE project SET equipment = ?::jsonb, hud_settings = ?::jsonb WHERE id = 1", """
                {"revision": 3, "actionSets": [], "items": [{"id": "sword", "icon": {"spriteId": 1, "frame": {"col": 1, "flip": true}}}, {"id": "key", "icon": null}, {"id": "map"}]}""", """
                {"showKeys": false, "icons": {"rupee": {"spriteId": 1, "frame": {"col": 2, "flip": false}}, "bossKey": null}}""");
        jdbc.update("INSERT INTO project (id, owner_id, name, equipment, hud_settings) VALUES (2, 1, 'Two', '{\"revision\": 0, \"items\": []}', '{\"icons\": null}')");
        migrate("47");

        assertJson(jdbc.queryForObject("SELECT equipment::text FROM project WHERE id = 1", String.class), """
                {"revision": 3, "actionSets": [], "items": [{"id": "sword", "icon": {"spriteId": 1, "frame": {"col": 1}}}, {"id": "key", "icon": null}, {"id": "map"}]}""");
        assertJson(jdbc.queryForObject("SELECT hud_settings::text FROM project WHERE id = 1", String.class), """
                {"showKeys": false, "icons": {"rupee": {"spriteId": 1, "frame": {"col": 2}}, "bossKey": null}}""");
        assertJson(jdbc.queryForObject("SELECT equipment::text FROM project WHERE id = 2", String.class), "{\"revision\": 0, \"items\": []}");
        assertJson(jdbc.queryForObject("SELECT hud_settings::text FROM project WHERE id = 2", String.class), "{\"icons\": null}");
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', quoteCharacter = '`', value = {
        "{\"states\": [{\"frames\": [{\"flip\": \"x\"}]}]}|tileset 2 has a sprite frame with the unknown flip \"x\"",
        "{\"actions\": [{\"sequences\": {\"up\": {\"steps\": [{\"id\": \"u\", \"held\": 7}]}}}]}|tileset 2 has unknown parts in the action step \"u\"",
        "{\"actions\": [{\"sequences\": {\"up\": {\"steps\": [{\"id\": \"u\", \"parts\": {}}]}}}]}|tileset 2 has unknown parts in the action step \"u\"",
    })
    void failsForUnknownContentAndChangesNothing(String metadata, String reason) {
        String valid = "{\"states\": [{\"frames\": [{\"col\": 0, \"flip\": true}]}]}";
        sprite(1, valid);
        sprite(2, metadata);

        assertThatThrownBy(() -> migrate("47")).hasStackTraceContaining(reason);

        assertMetadata(1, valid);
        assertMetadata(2, metadata);
    }

    private void migrate(String version) {
        Flyway.configure().dataSource(jdbc.getDataSource()).target(version).load().migrate();
    }

    private void sprite(long id, String metadata) {
        jdbc.update("""
                INSERT INTO tileset (id, project_id, name, image_url, asset_type, tile_width, tile_height, columns, rows,
                                     margin, spacing, type, editor_groups, metadata)
                VALUES (?, 1, 'Hero', '/a.png', 'CHARACTER', 16, 16, 4, 4, 0, 0, 'background', '[]', ?::jsonb)
                """, id, metadata);
    }

    private void assertMetadata(long id, String expected) {
        assertJson(jdbc.queryForObject("SELECT metadata::text FROM tileset WHERE id = ?", String.class, id), expected);
    }

    private static void assertJson(String actual, String expected) {
        assertThat(parse(actual)).isEqualTo(parse(expected));
    }

    private static JsonNode parse(String json) {
        try {
            return new ObjectMapper().readTree(json);
        } catch (JsonProcessingException exception) {
            throw new AssertionError(exception);
        }
    }
}
