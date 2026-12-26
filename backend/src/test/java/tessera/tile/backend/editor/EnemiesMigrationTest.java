package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Runs migration V31 on a stored map. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class EnemiesMigrationTest {
    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    @Test
    void existingMapsGetNoEnemies() {
        var dataSource = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        var jdbc = new JdbcTemplate(dataSource);
        Flyway.configure().dataSource(dataSource).target("30").load().migrate();
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");
        jdbc.update("""
                INSERT INTO game_map (id, project_id, name, width, height, tile_width, tile_height, layers, objects)
                VALUES (1, 1, 'Town', 5, 4, 16, 16, '[]', '[{"x": 1}]')
                """);
        var before = jdbc.queryForMap("SELECT * FROM game_map");

        Flyway.configure().dataSource(dataSource).target("31").load().migrate();

        var after = jdbc.queryForMap("SELECT * FROM game_map");
        assertThat(after.remove("enemies")).hasToString("[]");
        assertThat(after).isEqualTo(before);
    }
}
