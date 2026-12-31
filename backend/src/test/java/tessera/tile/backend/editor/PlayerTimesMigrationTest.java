package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Runs migration V51. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
class PlayerTimesMigrationTest {
    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        jdbc = new JdbcTemplate(MigrationDatabase.at("50"));
        jdbc.update("INSERT INTO user_account (id, username, password_hash, role) VALUES (1, 'alex', '-', 'USER')");
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', quoteCharacter = '`', value = {
            "                                                    | \"pushDuration\": 0.15, \"invincibleDuration\": 0.8",
            "\"pushDuration\": null, \"invincibleDuration\": null | \"pushDuration\": 0.15, \"invincibleDuration\": 0.8",
            "\"pushDuration\": 0.35                               | \"pushDuration\": 0.35, \"invincibleDuration\": 0.8",
            "\"pushDuration\": null, \"invincibleDuration\": 2    | \"pushDuration\": 0.15, \"invincibleDuration\": 2",
            "\"pushDuration\": 0.35, \"invincibleDuration\": 2    | \"pushDuration\": 0.35, \"invincibleDuration\": 2"})
    void addsTheDefaultsAndKeepsEverythingElse(String times, String expected) {
        // Null is stored on purpose for some other settings.
        String others = "\"spriteId\": 8, \"moveSpeed\": 3.5, \"canSwim\": null, \"walkingArea\": null, \"loadout\": {\"ownedItemIds\": [null]}";
        jdbc.update("INSERT INTO project (id, owner_id, name, player_config) VALUES (1, 1, 'One', ?::jsonb)", "{" + others + (times == null ? "" : ", " + times) + "}");

        migrate();

        assertThat(jdbc.queryForObject("SELECT player_config = ?::jsonb FROM project", Boolean.class, "{" + others + ", " + expected + "}")).isTrue();
    }

    @Test
    void aProjectWithoutAPlayerStaysWithoutOne() {
        jdbc.update("INSERT INTO project (id, owner_id, name, player_config) VALUES (1, 1, 'One', NULL), (2, 1, 'Two', 'null')");

        migrate();

        assertThat(jdbc.queryForList("SELECT COALESCE(player_config::text, 'SQL') FROM project ORDER BY id", String.class)).containsExactly("SQL", "null");
    }

    private void migrate() {
        MigrationDatabase.migrate(jdbc.getDataSource(), "51");
    }
}
