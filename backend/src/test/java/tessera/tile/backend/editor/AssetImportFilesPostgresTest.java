package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tessera.tile.backend.editor.EditorDtos.AssetImportResponse;
import tessera.tile.backend.editor.model.AssetType;

/** Which files remain after successful and failed imports. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password="
})
class AssetImportFilesPostgresTest {
    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");
    @TempDir private static Path root;

    @Autowired private AssetImportService service;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private PlatformTransactionManager transactions;

    private long projectId;
    private Set<Path> successful;

    @DynamicPropertySource
    static void environment(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("asset.storage.base-path", () -> root.toString());
    }

    @BeforeEach
    void setUp() throws IOException {
        jdbc.update("TRUNCATE user_account CASCADE");
        long userId = insert("INSERT INTO user_account (username, password_hash, role) VALUES ('alex', '-', 'USER') RETURNING id");
        projectId = insert("INSERT INTO project (owner_id, name) VALUES (?, 'Project') RETURNING id", userId);
        AssetImportResponse existing = createImport("Existing", 16);
        successful = files();
        assertThat(successful).contains(
                file(existing.sourceImageUrl()), file(existing.tiles().getFirst().imageUrl()));
    }

    @Test
    void invalidImportsWriteNothing() throws IOException {
        assertThatIllegalArgumentException().isThrownBy(() -> createImport("Small", 8));
        assertThatIllegalArgumentException().isThrownBy(() -> createImport(" ", 16));
        assertThat(files()).isEqualTo(successful);
    }

    @Test
    void failedTileWritesRemoveOnlyTheirImport() throws IOException {
        try (var images = Mockito.mockStatic(ImageIO.class, Mockito.CALLS_REAL_METHODS)) {
            images.when(() -> ImageIO.write(Mockito.any(), Mockito.eq("png"), Mockito.any(java.io.File.class)))
                    .thenThrow(new IOException("Disk full"));
            assertThatThrownBy(() -> createImport("Broken", 16)).isInstanceOf(UncheckedIOException.class);
        }
        assertThat(files()).isEqualTo(successful);
    }

    @Test
    void databaseErrorsRemoveOnlyTheirImport() throws IOException {
        // The column has a limit of 120 characters, and the service does not check the length.
        assertThatThrownBy(() -> createImport("x".repeat(200), 16)).isInstanceOf(RuntimeException.class);
        assertThat(files()).isEqualTo(successful);
    }

    @Test
    void laterRollbacksRemoveOnlyTheirImport() throws IOException {
        new TransactionTemplate(transactions).executeWithoutResult(status -> {
            createImport("Rolled back", 16);
            status.setRollbackOnly();
        });
        assertThat(files()).isEqualTo(successful);
    }

    private AssetImportResponse createImport(String name, int size) {
        try {
            var bytes = new ByteArrayOutputStream();
            ImageIO.write(new BufferedImage(size, size, BufferedImage.TYPE_INT_ARGB), "png", bytes);
            return service.createImport(projectId, "alex", name, AssetType.ENVIRONMENT,
                    new MockMultipartFile("file", "tiles.png", "image/png", bytes.toByteArray()));
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }

    private Path file(String url) {
        return root.resolve(url.substring("/assets/".length()));
    }

    /** All files and directories, so that empty directories are noticed too. */
    private Set<Path> files() throws IOException {
        try (var files = Files.walk(root)) {
            return Set.copyOf(files.toList());
        }
    }

    private long insert(String sql, Object... values) {
        return jdbc.queryForObject(sql, Long.class, values);
    }
}
