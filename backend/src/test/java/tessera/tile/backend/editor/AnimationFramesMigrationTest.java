package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Runs migration V52. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class AnimationFramesMigrationTest {
    /** The tile 3,0 has the frame 1,1 and shows itself again. */
    private static final String SLOTS = """
            {"3,0": {"animated": true, "frameCount": 3, "frameDuration": 90, "frameSlots": [{"col": 3, "row": 0}, {"col": 1, "row": 1}, {"col": 3, "row": 0}]},
             "1,1": {"animated": false, "sourceRef": "restitch/4/1"}, "0,0": {"animated": false, "frameCount": 1}}""";
    private static final String FRAMES = "\"animationFrames\": [{\"tileId\": 4, \"tileIndex\": 3, \"x\": 0, \"y\": 0}, {\"tileId\": 6, \"tileIndex\": 5, \"x\": 0, \"y\": 0}]";

    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        jdbc = new JdbcTemplate(MigrationDatabase.at("51"));
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");
    }

    @Test
    void removesTheCopiesAndKeepsEverythingElse() {
        String groups = """
                [{"id": "a", "name": "Plain"}, {"id": "b", "name": "Water", "tiles": ["3,0", "0,0"], "metadata": {"width": 2,
                  "tileOverrides": {"4": {%s"animationFrameDuration": 90, "animationLoop": true, "solid": true}, "1": {"solid": false}, "9": null},
                  "unresolvedTileOverrides": {"7": {%s"tileType": "water"}}}},
                 {"id": "c", "name": "Empty", "metadata": {"tileOverrides": {}, "unresolvedTileOverrides": null}}]""";
        tileset(1, SLOTS, groups.formatted(FRAMES + ", ", FRAMES + ", "));

        migrate();

        assertThat(jdbc.queryForObject("SELECT editor_groups = ?::jsonb FROM tileset", Boolean.class, groups.formatted("", ""))).isTrue();
        assertThat(jdbc.queryForObject("SELECT tile_map = ?::jsonb FROM tileset", Boolean.class,
                SLOTS.replace("\"frameCount\": 3, ", "").replace(", \"frameCount\": 1", ""))).isTrue();
    }

    @Test
    void tilesetsWithoutAnimationsStayAsTheyAre() {
        tileset(1, "{\"0,0\": {}}", "[{\"id\": \"a\", \"tiles\": [\"0,0\"], \"metadata\": {\"tileOverrides\": {\"1\": {\"solid\": true}}}}]");
        tileset(2, "{}", "[]");
        var before = everything();

        migrate();

        assertThat(everything()).isEqualTo(before);
    }

    @Test
    void aFrameThatIsATileOfAGroupStopsTheMigrationAndChangesNothing() {
        tileset(1, SLOTS, "[{\"id\": \"a\", \"name\": \"Water\", \"tiles\": [\"3,0\"], \"metadata\": {\"tileOverrides\": {\"4\": {" + FRAMES + "}}}}]");
        tileset(2, SLOTS, "[{\"id\": \"a\", \"name\": \"Water\", \"tiles\": [\"3,0\"]}, {\"id\": \"b\", \"name\": \"Coast\", \"tiles\": [\"0,0\", \"1,1\"]}]");
        var before = everything();

        assertThatThrownBy(this::migrate)
                .hasMessageContaining("tileset 2 \"Sheet\", group \"Coast\": its tile 1,1 is also a frame of the animated tile 3,0");

        assertThat(everything()).isEqualTo(before);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history WHERE version = '52' AND success", Long.class)).isZero();
    }

    private void migrate() {
        MigrationDatabase.migrate(jdbc.getDataSource(), "52");
    }

    private void tileset(long id, String slots, String groups) {
        jdbc.update("""
                INSERT INTO tileset (id, project_id, name, image_url, tile_width, tile_height, columns, rows, margin, spacing, tile_map, editor_groups)
                VALUES (?, 1, 'Sheet', '/sheet.png', 16, 16, 4, 4, 0, 0, ?::jsonb, ?::jsonb)""", id, slots, groups);
    }

    private List<Map<String, Object>> everything() {
        return jdbc.queryForList("SELECT id, tile_map::text, editor_groups::text, updated_at FROM tileset ORDER BY id");
    }
}
