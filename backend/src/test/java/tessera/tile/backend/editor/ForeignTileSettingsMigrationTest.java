package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Runs migration V22 on groups with settings of other groups. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class ForeignTileSettingsMigrationTest {
    /** Tile 1 is foreign. Tile 3 has a position, tile 18 has only the slot 1,1. */
    private static final String GROUP = """
            {"id": "door", "tiles": ["2,0", "1,1"], "tileRefs": [{"x": 0, "y": 0, "tileId": 3}], "metadata": {"width": 2,
             "tileOverrides": {%s"3": {"solid": true}, "18": {"solid": false}}}}""";
    private static final String FOREIGN = "\"1\": {\"animationLoop\": true}, ";
    private static final String EMPTY = """
            {"id": "empty", "tiles": [], "metadata": {"tileOverrides": {%s}}}""";
    private static final String WITHOUT_SETTINGS = """
            {"id": "plain", "tiles": ["0,0"], "metadata": {"width": 1}}""";
    private static final String TILE_MAP = "{\"2,0\": {\"animated\": false}, \"1,1\": {\"animated\": false}}";

    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    private JdbcTemplate jdbc;

    @Test
    void removesOnlyTheSettingsOfOtherGroups() {
        var dataSource = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        jdbc = new JdbcTemplate(dataSource);
        Flyway.configure().dataSource(dataSource).target("21").load().migrate();
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");
        String before = "[" + GROUP.formatted(FOREIGN) + "," + EMPTY.formatted("\"1\": {\"solid\": true}") + "," + WITHOUT_SETTINGS + "]";
        String expected = "[" + GROUP.formatted("") + "," + EMPTY.formatted("") + "," + WITHOUT_SETTINGS + "]";
        tileset(1, before, TILE_MAP);
        tileset(2, before, "{}");
        tileset(3, "[]", TILE_MAP);

        Flyway.configure().dataSource(dataSource).target("22").load().migrate();

        assertGroups(1, expected);
        assertGroups(2, before);
        assertGroups(3, "[]");
        assertThat(jdbc.queryForObject("SELECT tile_map = ?::jsonb FROM tileset WHERE id = 1", Boolean.class, TILE_MAP)).isTrue();
    }

    private void assertGroups(long id, String expected) {
        assertThat(jdbc.queryForObject("SELECT editor_groups::text FROM tileset WHERE id = ?", String.class, id))
                .isEqualTo(jdbc.queryForObject("SELECT (?::jsonb)::text", String.class, expected));
    }

    private void tileset(long id, String groups, String tileMap) {
        jdbc.update("""
                INSERT INTO tileset (id, project_id, name, image_url, asset_type, tile_width, tile_height, columns, rows,
                                     margin, spacing, type, editor_groups, tile_map)
                VALUES (?, 1, 'Tiles', '/a.png', 'ENVIRONMENT', 16, 16, 16, 2, 0, 0, 'object', ?::jsonb, ?::jsonb)
                """, id, groups, tileMap);
    }
}
