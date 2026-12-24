package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Runs migration V21 on tilesets with the former default group "Objects". Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class DefaultObjectsGroupMigrationTest {
    private static final String GRASS = """
            {"id": "grass", "name": "Grass", "tiles": ["0,0"], "system": false, "metadata": {"width": 2}}""";
    private static final String EMPTY = """
            {"id": "objects", "name": "Objects", "type": "object", "system": true, "tiles": []}""";
    private static final String FILLED = """
            {"id": "objects", "name": "Objects", "type": "object", "system": true, "tiles": ["1,0"],
             "metadata": {"width": 1, "systemRole": "objects"}}""";

    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    private JdbcTemplate jdbc;

    @Test
    void removesTheDefaultGroup() {
        var dataSource = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        jdbc = new JdbcTemplate(dataSource);
        Flyway.configure().dataSource(dataSource).target("20").load().migrate();
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");
        tileset(1, "background", GRASS, EMPTY);
        tileset(2, "background", FILLED, GRASS);
        tileset(3, "object", GRASS, EMPTY);
        tileset(4, "object", FILLED);
        tileset(5, "background", FILLED, EMPTY, FILLED);
        tileset(6, "background");
        tileset(7, "background", EMPTY);

        Flyway.configure().dataSource(dataSource).target("21").load().migrate();

        String grass = "[{\"id\": \"grass\", \"name\": \"Grass\", \"tiles\": [\"0,0\"], \"metadata\": {\"width\": 2}}]";
        for (long id : new long[] {1, 2, 3}) assertThat(groups(id)).as("tileset %d", id).isEqualTo(grass);
        assertThat(groups(4)).contains("\"id\": \"objects\"", "\"1,0\"").doesNotContain("system");
        assertThat(jdbc.queryForList("""
                SELECT DISTINCT item ->> 'id' FROM tileset, jsonb_array_elements(editor_groups) item WHERE tileset.id = 5
                """, String.class)).hasSize(2).doesNotContain("objects");
        assertThat(groups(6)).isEqualTo("[]");
        assertThat(groups(7)).isEqualTo("[]");
    }

    private String groups(long id) {
        return jdbc.queryForObject("SELECT editor_groups::text FROM tileset WHERE id = ?", String.class, id);
    }

    private void tileset(long id, String type, String... groups) {
        jdbc.update("""
                INSERT INTO tileset (id, project_id, name, image_url, asset_type, tile_width, tile_height, columns, rows,
                                     margin, spacing, type, editor_groups)
                VALUES (?, 1, 'Tiles', '/a.png', 'ENVIRONMENT', 16, 16, 16, 1, 0, 0, ?, ?::jsonb)
                """, id, type, "[" + String.join(",", groups) + "]");
    }
}
