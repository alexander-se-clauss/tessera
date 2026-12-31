package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Runs migration V31 on a stored map. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class EnemiesMigrationTest {
    @Test
    void existingMapsGetNoEnemies() {
        var dataSource = MigrationDatabase.at("30");
        var jdbc = new JdbcTemplate(dataSource);
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
        jdbc.update("INSERT INTO project (id, owner_id, name) VALUES (1, 1, 'One')");
        jdbc.update("""
                INSERT INTO game_map (id, project_id, name, width, height, tile_width, tile_height, layers, objects)
                VALUES (1, 1, 'Town', 5, 4, 16, 16, '[]', '[{"x": 1}]')
                """);
        var before = jdbc.queryForMap("SELECT * FROM game_map");

        MigrationDatabase.migrate(dataSource, "31");

        var after = jdbc.queryForMap("SELECT * FROM game_map");
        assertThat(after.remove("enemies")).hasToString("[]");
        assertThat(after).isEqualTo(before);
    }
}
