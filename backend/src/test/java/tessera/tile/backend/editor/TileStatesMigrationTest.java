package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Runs migration V23 on groups with states. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class TileStatesMigrationTest {
    private static final String STATES = """
            "isStateful": true, "stateDefs": [{"id": "off", "sprite": {"tileIndex": %d}}, {"id": "on", "sprite": {"tileIndex": 0}}],
            "stateTransitions": [{"id": "t"}]""";

    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    private JdbcTemplate jdbc;

    @Test
    void movesTheStatesToOneTile() {
        var dataSource = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        jdbc = new JdbcTemplate(dataSource);
        Flyway.configure().dataSource(dataSource).target("22").load().migrate();
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");

        // The first state shows the second tile (index 17), which has a setting already.
        tileset(1, group("0,0\", \"1,1", STATES.formatted(17) + ", \"tileOverrides\": {\"18\": {\"solid\": true}}"));
        // No tile of the group is shown, so the first tile gets the states.
        tileset(2, group("2,0\", \"3,0", STATES.formatted(9)));
        // The ID of the tile comes from its position.
        tileset(3, """
                [{"id": "g", "tiles": ["5,0", "4,0"], "tileRefSlots": ["4,0"], "tileRefs": [{"x": 0, "y": 0, "tileId": 77}],
                  "metadata": {"width": 2, %s}}]""".formatted(STATES.formatted(4)));
        String unchanged = """
                [{"id": "g", "tiles": ["2,0"], "metadata": {"width": 2}}, {"id": "h", "tiles": []}]""";
        tileset(4, unchanged);
        tileset(5, """
                [{"id": "g", "tiles": [], "metadata": {"width": 2, %s}}]""".formatted(STATES.formatted(4)));
        tileset(6, "[]");

        Flyway.configure().dataSource(dataSource).target("23").load().migrate();

        assertGroups(1, group("0,0\", \"1,1", "\"tileOverrides\": {\"18\": {\"solid\": true, %s}}".formatted(STATES.formatted(17))));
        assertGroups(2, group("2,0\", \"3,0", "\"tileOverrides\": {\"3\": {%s}}".formatted(STATES.formatted(9))));
        assertGroups(3, """
                [{"id": "g", "tiles": ["5,0", "4,0"], "tileRefSlots": ["4,0"], "tileRefs": [{"x": 0, "y": 0, "tileId": 77}],
                  "metadata": {"width": 2, "tileOverrides": {"77": {%s}}}}]""".formatted(STATES.formatted(4)));
        assertGroups(4, unchanged);
        assertGroups(5, """
                [{"id": "g", "tiles": [], "metadata": {"width": 2}}]""");
        assertGroups(6, "[]");
    }

    private static String group(String tiles, String metadata) {
        return "[{\"id\": \"g\", \"tiles\": [\"%s\"], \"metadata\": {\"width\": 2, %s}}]".formatted(tiles, metadata);
    }

    private void assertGroups(long id, String expected) {
        assertThat(jdbc.queryForObject("SELECT editor_groups::text FROM tileset WHERE id = ?", String.class, id))
                .isEqualTo(jdbc.queryForObject("SELECT (?::jsonb)::text", String.class, expected));
    }

    private void tileset(long id, String groups) {
        jdbc.update("""
                INSERT INTO tileset (id, project_id, name, image_url, asset_type, tile_width, tile_height, columns, rows,
                                     margin, spacing, type, editor_groups, tile_map)
                VALUES (?, 1, 'Tiles', '/a.png', 'ENVIRONMENT', 16, 16, 16, 2, 0, 0, 'object', ?::jsonb, '{}'::jsonb)
                """, id, groups);
    }
}
