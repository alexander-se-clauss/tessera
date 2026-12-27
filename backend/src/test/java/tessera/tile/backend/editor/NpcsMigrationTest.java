package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Runs migration V32 on a stored map with an event of the type "npc". Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class NpcsMigrationTest {
    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    @Test
    void existingMapsGetNoNpcsAndKeepTheirEvents() {
        var dataSource = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        var jdbc = new JdbcTemplate(dataSource);
        Flyway.configure().dataSource(dataSource).target("31").load().migrate();
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");
        jdbc.update("""
                INSERT INTO game_map (id, project_id, name, width, height, tile_width, tile_height, layers, objects, enemies)
                VALUES (1, 1, 'Town', 5, 4, 16, 16, '[]', '[{"x": 1}]', '[{"x": 2}]')
                """);
        jdbc.update("""
                INSERT INTO map_event (id, map_id, name, x, y, type, properties)
                VALUES (1, 1, 'Guard', 1, 2, 'npc', '{"interaction": {"type": "trigger", "triggerId": "gate"}}')
                """);
        var mapBefore = jdbc.queryForMap("SELECT * FROM game_map");
        var eventBefore = jdbc.queryForMap("SELECT * FROM map_event");

        Flyway.configure().dataSource(dataSource).target("32").load().migrate();

        var mapAfter = jdbc.queryForMap("SELECT * FROM game_map");
        assertThat(mapAfter.remove("npcs")).hasToString("[]");
        assertThat(mapAfter).isEqualTo(mapBefore);
        assertThat(jdbc.queryForMap("SELECT * FROM map_event")).isEqualTo(eventBefore);
    }
}
