package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Runs migration V30 on players with the former setting "Mirrored Sprites". Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class MirroredStatesMigrationTest {
    private static final String LEFT_TO_RIGHT = "{\"leftToRight\": true, \"rightToLeft\": false}";
    private static final String RIGHT_TO_LEFT = "{\"leftToRight\": false, \"rightToLeft\": true}";
    private static final String BOTH = "{\"leftToRight\": true, \"rightToLeft\": true}";
    private static final String NONE = "{\"leftToRight\": false, \"rightToLeft\": false}";
    private static final String IDLE = state("idle", "idle", 1);

    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    private JdbcTemplate jdbc;

    @Test
    void turnsTheSettingIntoLinks() {
        var dataSource = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        jdbc = new JdbcTemplate(dataSource);
        Flyway.configure().dataSource(dataSource).target("29").load().migrate();
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");

        project(1, LEFT_TO_RIGHT, IDLE, state("walk_left", "walk", 2), state("idle_left", "idle", 1));
        project(2, RIGHT_TO_LEFT, IDLE, state("walk_right", "walk", 1));
        project(3, BOTH, IDLE, state("walk_left", "walk", 1), state("walk_right", "walk", 1), state("idle_right", "idle", 1));
        project(4, NONE, IDLE, state("walk_left", "walk", 1));
        project(5, "null", IDLE, state("walk_left", "walk", 1));
        project(6, null, IDLE, state("walk_left", "walk", 1));
        project(7, RIGHT_TO_LEFT, IDLE, state("walk_left", "walk", 1));
        project(8, LEFT_TO_RIGHT, IDLE, state("walk_left", "walk", 0));
        // Names that the preview matched loosely. The exact name comes first, then a part of the name, then the tag.
        project(9, LEFT_TO_RIGHT, IDLE, state(" Hero Walk-Left 2 ", "custom", 1));
        project(10, LEFT_TO_RIGHT, state("Left", "walk", 1), state("left_walk", "custom", 1), state("Walk Left", "custom", 1));
        project(11, LEFT_TO_RIGHT, IDLE, state("left", "walk", 1), state("left", "custom", 1));
        project(12, LEFT_TO_RIGHT, IDLE, state("walk_left", "walk", 1), state("Right Walk", "custom", 1));
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (13, 1, 'No player')");

        Flyway.configure().dataSource(dataSource).target("30").load().migrate();

        assertThat(links(1)).containsExactly("walk_right walk -> walk_left", "idle_right idle -> idle_left");
        assertThat(links(2)).containsExactly("walk_left walk -> walk_right");
        assertThat(links(3)).containsExactly("idle_left idle -> idle_right");
        for (long id : new long[] {4, 5, 6, 7, 8, 12}) assertThat(links(id)).as("project %d", id).isEmpty();
        assertThat(links(9)).containsExactly("walk_right custom ->  Hero Walk-Left 2 ");
        assertThat(links(10)).containsExactly("walk_right custom -> Walk Left");
        assertThat(links(11)).containsExactly("walk_right walk -> left");

        // The other states and values stay as they were, and links have no copies of the frames.
        assertThat(jdbc.queryForObject("SELECT metadata -> 'states' -> 1 = ?::jsonb FROM tileset WHERE id = 1", Boolean.class,
                state("walk_left", "walk", 2))).isTrue();
        assertThat(jdbc.queryForObject("SELECT metadata #>> '{states,3,frames}' FROM tileset WHERE id = 1", String.class)).isEqualTo("[]");
        assertThat(jdbc.queryForObject("SELECT metadata ->> 'kind' FROM tileset WHERE id = 1", String.class)).isEqualTo("sprite");
        assertThat(jdbc.queryForList("SELECT DISTINCT player_config - 'spriteId' FROM project WHERE id <> 13", String.class))
                .containsExactly("{\"moveSpeed\": 3}");
        assertThat(jdbc.queryForObject("SELECT player_config IS NULL FROM project WHERE id = 13", Boolean.class)).isTrue();
    }

    /** The added states of the sprite, e.g. "walk_right walk -> walk_left". */
    private List<String> links(long id) {
        return jdbc.queryForList("""
                SELECT (link.content ->> 'name') || ' ' || (link.content ->> 'tag') || ' -> ' || (source.content ->> 'name')
                FROM tileset
                CROSS JOIN jsonb_array_elements(metadata -> 'states') WITH ORDINALITY AS link (content, position)
                JOIN jsonb_array_elements(metadata -> 'states') AS source (content) ON source.content ->> 'id' = link.content ->> 'mirrorOf'
                WHERE tileset.id = ? ORDER BY link.position""", String.class, id);
    }

    private static String state(String name, String tag, int frames) {
        return "{\"id\": \"%s/%s\", \"name\": \"%s\", \"tag\": \"%s\", \"frames\": [%s]}"
                .formatted(name, tag, name, tag, String.join(",", java.util.Collections.nCopies(frames, "{\"col\": 1}")));
    }

    /** A project whose player uses a sprite with the same ID. */
    private void project(long id, String mirror, String... states) {
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (?, 1, ?)", id, "Project " + id);
        jdbc.update("""
                INSERT INTO tileset (id, project_id, name, image_url, asset_type, tile_width, tile_height, columns, rows,
                                     margin, spacing, type, editor_groups, metadata)
                VALUES (?, ?, 'Hero', '/a.png', 'CHARACTER', 16, 16, 4, 4, 0, 0, 'background', '[]',
                        jsonb_build_object('kind', 'sprite', 'states', ?::jsonb))
                """, id, id, "[" + String.join(",", states) + "]");
        jdbc.update("UPDATE project SET player_config = ?::jsonb WHERE id = ?",
                "{\"spriteId\": %d, \"moveSpeed\": 3%s}".formatted(id, mirror == null ? "" : ", \"mirrorMovements\": " + mirror), id);
    }
}
