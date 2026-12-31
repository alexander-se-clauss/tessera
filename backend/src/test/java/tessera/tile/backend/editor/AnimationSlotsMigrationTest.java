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

/** Runs migration V46 on stored tilesets with 4 columns. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class AnimationSlotsMigrationTest {
    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    /** The tile 3,0 (ID 4) continues in the next row. */
    private static final String SLOTS = """
            {"3,0": {"animated": true, "frameCount": 2, "frameDuration": 90, "sourceRef": "restitch/4/0", "frameSlots": [{"col": 3, "row": 0}, {"col": 1, "row": 1}]},
             "1,1": {"animated": false, "sourceRef": "restitch/4/1"}, "0,0": {"animated": false}}
            """;
    private static final String FRAMES = "\"animationFrames\": [{\"tileId\": 4, \"tileIndex\": 3, \"x\": 0, \"y\": 0}, {\"tileId\": 6, \"tileIndex\": 5, \"x\": 0, \"y\": 0}]";

    private DriverManagerDataSource dataSource;
    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        dataSource = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        jdbc = new JdbcTemplate(dataSource);
        jdbc.execute("DROP SCHEMA public CASCADE");
        jdbc.execute("CREATE SCHEMA public");
        Flyway.configure().dataSource(dataSource).target("45").load().migrate();
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");
    }

    @Test
    void removesTheSecondListAndTheOffsetsAndKeepsEverythingElse() {
        String settings = "{\"4\": {%s \"solid\": true, \"animationFrameDuration\": 90, \"animationLoop\": true, " + FRAMES + "}, \"1\": {%s \"solid\": false}}";
        tileset(1, SLOTS, group("[\"3,0\", \"0,0\"]", "[{\"tileId\": 4, \"x\": 0, \"y\": 0}, {\"tileId\": 1, \"x\": 1, \"y\": 0}]",
                settings.formatted("\"animationFrameTileIds\": [4, 6],", "\"sourceOffsetX\": 3, \"sourceOffsetY\": 0,")));

        migrate();

        assertThat(slots(1)).isEqualTo(normalized(SLOTS));
        assertThat(groups(1)).isEqualTo(normalized(group("[\"3,0\", \"0,0\"]",
                "[{\"tileId\": 4, \"x\": 0, \"y\": 0}, {\"tileId\": 1, \"x\": 1, \"y\": 0}]", settings.formatted("", ""))));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {"[4, 6]", "[6]", "[6, 4]"})
    void aListWithOnlyIdsBecomesTheFramesOfTheSlots(String ids) {
        tileset(1, SLOTS, group("[\"3,0\"]", null, "{\"4\": {\"animationFrameTileIds\": " + ids + "}}"));

        migrate();

        assertThat(groups(1)).isEqualTo(normalized(group("[\"3,0\"]", null, "{\"4\": {" + FRAMES + "}}")));
    }

    @Test
    void theNextTilesOfTheRowBecomeExplicitFrames() {
        tileset(1, "{\"0,0\": {\"animated\": true, \"frameCount\": 1}, \"1,2\": {\"animated\": true, \"frameCount\": 3, \"frameDuration\": 0}, \"2,2\": {}, \"3,2\": {\"animated\": false}, \"0,3\": {}}", "[]");

        migrate();

        assertThat(slots(1)).isEqualTo(normalized("""
                {"0,0": {"animated": true, "frameCount": 1, "frameDuration": 120, "frameSlots": [{"col": 0, "row": 0}]},
                 "1,2": {"animated": true, "frameCount": 3, "frameDuration": 120, "frameSlots": [{"col": 1, "row": 2}, {"col": 2, "row": 2}, {"col": 3, "row": 2}]},
                 "2,2": {}, "3,2": {"animated": false}, "0,3": {}}
                """));
    }

    @Test
    void currentAndUnfinishedDataStaysAsItIs() {
        // The IDs 9 and 10 are from the dialog in which the tiles were added.
        tileset(1, SLOTS, group("[\"3,0\", \"0,0\"]", "[{\"tileId\": 9, \"x\": 0, \"y\": 0}, {\"tileId\": 1, \"x\": 0, \"y\": 0, \"unplaced\": true}]", """
                {"9": {"animationFrames": [{"tileId": 9, "tileIndex": 3, "x": 0, "y": 0}, {"tileId": 10, "tileIndex": 5, "x": 0, "y": 0}], "animationFrameDuration": 90},
                 "1": {"animationFrames": [{"tileId": 1, "tileIndex": 0, "x": 0, "y": 0}], "animationFrameDuration": 300}, "77": {"solid": true}}
                """));
        // A frame whose slot was removed stays missing.
        tileset(2, "{\"0,0\": {\"animated\": true, \"frameCount\": 2, \"frameDuration\": 50, \"frameSlots\": [{\"col\": 0, \"row\": 0}, {\"col\": 2, \"row\": 0}]}}",
                "[{\"id\": \"a\", \"name\": \"A\"}, {\"id\": \"b\", \"name\": \"B\", \"tiles\": [], \"tileRefs\": null, \"metadata\": {\"tileOverrides\": null}}]");
        tileset(3, "{}", "[]");
        var before = everything();

        migrate();

        assertThat(everything()).isEqualTo(before);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', quoteCharacter = '`', value = {
            "{\"1,0\": {\"animated\": true, \"frameCount\": 4}, \"2,0\": {}, \"3,0\": {}, \"0,1\": {}} | 1,0: its 4 frames do not fit into the row",
            "{\"1,0\": {\"animated\": true, \"frameCount\": 3}, \"2,0\": {}} | 1,0: not all of its 3 frames exist",
            "{\"1,0\": {\"animated\": true, \"frameCount\": 2}, \"2,0\": {\"animated\": true}} | 1,0: not all of its 2 frames exist",
            "{\"1,0\": {\"animated\": true, \"frameCount\": 3, \"frameSlots\": [{\"col\": 1, \"row\": 0}]}} | 1,0: frameCount is 3, but frameSlots has 1 frames",
            "{\"1,0\": {\"animated\": true, \"frameSlots\": [{\"col\": 2, \"row\": 0}]}} | 1,0: the first frame is another tile",
            "{\"1,0\": {\"animated\": true, \"frameSlots\": [{\"col\": 1, \"row\": 0}, {\"col\": 4}]}} | 1,0: a frame has no valid slot",
            "{\"1,0\": {\"frameCount\": 2}} | 1,0: the tile has frames, but is not animated",
            "{\"4,0\": {}} | 4,0: the slot is outside of the 4 columns",
            "{\"x\": {}} | x: the slot is not a position",
    })
    void unclearSlotsStopTheMigrationAndChangeNothing(String slots, String problem) {
        tileset(1, "{\"0,0\": {\"animated\": true, \"frameCount\": 2}, \"1,0\": {}}", "[]");
        tileset(51, slots, "[]");

        assertStops("tileset 51, tile " + problem);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', quoteCharacter = '`', value = {
            "\"animationFrameTileIds\": [4, 5], FRAMES | animationFrameTileIds and animationFrames differ",
            "\"animationFrameTileIds\": [4, 5]         | animationFrameTileIds and the slots of the tileset differ",
            "\"animationFrames\": [{\"tileId\": 4, \"tileIndex\": 3}] | animationFrames and the slots of the tileset differ",
            "\"animationFrames\": [{\"tileId\": 4, \"tileIndex\": 3}, {\"tileId\": 6, \"tileIndex\": 4}] | animationFrames and the slots of the tileset differ",
            "\"animationFrames\": [{\"tileId\": 6, \"tileIndex\": 5}] | the first frame is another tile",
            "\"animationFrameDuration\": 100, FRAMES   | animationFrameDuration and frameDuration of the tileset differ",
    })
    void contradictingFramesStopTheMigrationAndChangeNothing(String settings, String problem) {
        tileset(1, "{\"0,0\": {\"animated\": true, \"frameCount\": 2}, \"1,0\": {}}", "[]");
        tileset(51, SLOTS, group("[\"3,0\"]", "[{\"tileId\": 4, \"x\": 0, \"y\": 0}]", "{\"4\": {%s}}".formatted(settings.replace("FRAMES", FRAMES))));

        assertStops("tileset 51, group \"Water\", tileOverrides of tile 4: " + problem);
    }

    @Test
    void framesOfATileThatIsNotAnimatedStopTheMigration() {
        tileset(51, "{\"3,0\": {\"animated\": false}, \"1,1\": {}}", group("[\"3,0\"]", null, "{\"4\": {" + FRAMES + "}}"));

        assertStops("tileset 51, group \"Water\", tileOverrides of tile 4: animationFrames and the slots of the tileset differ");
    }

    /** The first used slot is 1,0. The ID 2 can mean this slot, or the second used one, which is 2,0. */
    @Test
    void anIdThatCanMeanTwoTilesStopsTheMigration() {
        tileset(51, "{\"1,0\": {}, \"2,0\": {}}", group("[\"1,0\", \"2,0\"]", null, "{\"2\": {\"solid\": true}}"));

        assertStops("tileset 51, group \"Water\", tileOverrides of tile 2: the ID can be tile 2,0 or the slot with this number");
    }

    private void assertStops(String problem) {
        var before = everything();
        assertThatThrownBy(this::migrate).hasMessageContaining(problem);
        assertThat(everything()).isEqualTo(before);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history WHERE version = '46' AND success", Long.class)).isZero();
    }

    private void migrate() {
        Flyway.configure().dataSource(dataSource).target("46").load().migrate();
    }

    private static String group(String tiles, String refs, String settings) {
        return "[{\"id\": \"a\", \"name\": \"Water\", \"tiles\": %s, \"tileRefs\": %s, \"metadata\": {\"width\": 2, \"tileOverrides\": %s}}]".formatted(tiles, refs, settings);
    }

    private void tileset(long id, String slots, String groups) {
        jdbc.update("""
                INSERT INTO tileset (id, project_id, name, image_url, tile_width, tile_height, columns, rows, margin, spacing, tile_map, editor_groups)
                VALUES (?, 1, 'Sheet', '/sheet.png', 16, 16, 4, 4, 0, 0, ?::jsonb, ?::jsonb)
                """, id, slots, groups);
    }

    private List<Map<String, Object>> everything() {
        return jdbc.queryForList("SELECT id, tile_map::text, editor_groups::text, updated_at FROM tileset ORDER BY id");
    }

    private String slots(long id) {
        return jdbc.queryForObject("SELECT tile_map::text FROM tileset WHERE id = ?", String.class, id);
    }

    private String groups(long id) {
        return jdbc.queryForObject("SELECT editor_groups::text FROM tileset WHERE id = ?", String.class, id);
    }

    private String normalized(String json) {
        return jdbc.queryForObject("SELECT (?::jsonb)::text", String.class, json);
    }
}
