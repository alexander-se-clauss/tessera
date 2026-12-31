package tessera.tile.backend.editor;

import java.util.HashSet;
import java.util.Set;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Databases for the tests of migrations. All tests share one container. Running all migrations for each test is slow, so
 * each start version is migrated once into a template, and every test gets a copy. The copy replaces the one before.
 * A test class still needs {@code @Testcontainers(disabledWithoutDocker = true)} to be skipped without Docker.
 */
final class MigrationDatabase {
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");
    private static final String COPY = "migration_test";
    private static final Set<String> TEMPLATES = new HashSet<>();

    private MigrationDatabase() {
    }

    /** A new database without data, after the migration with this version. */
    static synchronized DriverManagerDataSource at(String version) {
        // Testcontainers removes the container when the tests end.
        if (!POSTGRES.isRunning()) POSTGRES.start();
        var server = new JdbcTemplate(database(POSTGRES.getDatabaseName()));
        String template = "template_v" + version.replace('.', '_');
        if (!TEMPLATES.contains(version)) {
            // A failed attempt can have left one.
            server.execute("DROP DATABASE IF EXISTS " + template + " WITH (FORCE)");
            server.execute("CREATE DATABASE " + template);
            migrate(database(template), version);
            TEMPLATES.add(version);
        }
        server.execute("DROP DATABASE IF EXISTS " + COPY + " WITH (FORCE)");
        server.execute("CREATE DATABASE " + COPY + " TEMPLATE " + template);
        return database(COPY);
    }

    static void migrate(DataSource dataSource, String version) {
        Flyway.configure().dataSource(dataSource).target(version).load().migrate();
    }

    private static DriverManagerDataSource database(String name) {
        String url = "jdbc:postgresql://%s:%d/%s".formatted(POSTGRES.getHost(), POSTGRES.getFirstMappedPort(), name);
        return new DriverManagerDataSource(url, POSTGRES.getUsername(), POSTGRES.getPassword());
    }
}
