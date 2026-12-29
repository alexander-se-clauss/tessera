package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import java.util.Arrays;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tessera.tile.backend.editor.EditorDtos.ProjectRequest;
import tessera.tile.backend.editor.model.StoryData;
import tessera.tile.backend.editor.model.StoryData.Phase;

/** The story phases of a project in the database. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password=",
        "asset.storage.base-path=target/test-assets"
})
class StoryPhasesPostgresTest {
    private static final Phase SEARCH = new Phase("00000000-0000-4000-8000-000000000001", "Search");
    private static final Phase HOMECOMING = new Phase("00000000-0000-4000-8000-000000000002", "Homecoming");
    private static final Phase FEAST = new Phase("00000000-0000-4000-8000-000000000003", "Feast");

    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    /** Stands for the settings that refer to a phase. */
    @MockitoBean(name = "testReferences") private StoryPhaseReferences references;
    @Autowired private ProjectService projects;
    @Autowired private JdbcTemplate jdbc;

    private long projectId;
    private long otherProjectId;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @BeforeEach
    void setUp() {
        jdbc.update("TRUNCATE user_account CASCADE");
        long userId = jdbc.queryForObject("INSERT INTO user_account (username, password_hash, role) VALUES ('alex', '-', 'USER') RETURNING id", Long.class);
        jdbc.update("INSERT INTO user_account (username, password_hash, role) VALUES ('eve', '-', 'USER')");
        // Without the column, as a project from before.
        projectId = jdbc.queryForObject("INSERT INTO project (owner_id, name) VALUES (?, 'Project') RETURNING id", Long.class, userId);
        otherProjectId = jdbc.queryForObject("INSERT INTO project (owner_id, name) VALUES (?, 'Other') RETURNING id", Long.class, userId);
    }

    @Test
    void projectsFromBeforeAndNewOnesHaveNoNamedPhase() {
        assertThat(reload()).isEqualTo(StoryData.EMPTY);
        assertThat(projects.createProject("alex", new ProjectRequest("New", null, null, null, null)).story()).isEqualTo(StoryData.EMPTY);
    }

    @Test
    void appendsAndRenamesPhasesOfOneProject() {
        save(0, SEARCH);
        save(1, SEARCH, HOMECOMING);
        assertThat(reload()).isEqualTo(new StoryData(2, List.of(SEARCH, HOMECOMING)));

        save(2, new Phase(SEARCH.id(), "  The search "), HOMECOMING);
        assertThat(reload().phases()).containsExactly(new Phase(SEARCH.id(), "The search"), HOMECOMING);

        projects.updateProject(projectId, "alex", new ProjectRequest("Renamed", null, null, null, null));
        assertThat(reload().phases()).hasSize(2);
        assertThat(projects.getProject(otherProjectId, "alex").story()).isEqualTo(StoryData.EMPTY);
    }

    @Test
    void namesCanBeSwapped() {
        save(0, SEARCH, HOMECOMING);
        save(1, new Phase(SEARCH.id(), "Homecoming"), new Phase(HOMECOMING.id(), "Search"));
        assertThat(reload().phases()).extracting(Phase::name).containsExactly("Homecoming", "Search");
    }

    @Test
    void rejectsInvalidNamesAndIds() {
        for (String name : new String[] {null, "", "  ", "Standard", " standard ", "x".repeat(61)}) {
            assertRejected(new Phase(SEARCH.id(), name));
        }
        assertRejected(SEARCH, new Phase(HOMECOMING.id(), "SEARCH"));
        assertRejected(SEARCH, new Phase(SEARCH.id(), "Homecoming"));
        for (String id : new String[] {null, "", "standard", "1-1-1-1-1"}) assertRejected(new Phase(id, "Search"));
        assertRejected((Phase) null);
        assertRejected(IntStream.range(0, 51)
                .mapToObj(index -> new Phase("00000000-0000-4000-8000-%012d".formatted(index), "Phase " + index)).toArray(Phase[]::new));
        assertThatIllegalArgumentException().isThrownBy(() -> projects.updateStory(projectId, "alex", new StoryData(0, null)));
        assertThat(reload()).isEqualTo(StoryData.EMPTY);
    }

    @Test
    void phasesKeepTheirOrder() {
        save(0, SEARCH, HOMECOMING);
        assertThatIllegalArgumentException().isThrownBy(() -> save(1, HOMECOMING, SEARCH));
        assertThatIllegalArgumentException().isThrownBy(() -> save(1, FEAST, SEARCH, HOMECOMING));
        assertThatIllegalArgumentException().isThrownBy(() -> save(1, SEARCH, FEAST, HOMECOMING));
        assertThat(reload().phases()).containsExactly(SEARCH, HOMECOMING);
    }

    @Test
    void onlyAnUnusedPhaseCanBeDeleted() {
        save(0, SEARCH, HOMECOMING);
        when(references.usersOf(eq(projectId), any())).thenReturn(List.of());
        when(references.usersOf(projectId, SEARCH.id())).thenReturn(List.of("Map Village"));
        assertThatExceptionOfType(ResponseStatusException.class).isThrownBy(() -> save(1, HOMECOMING))
                .satisfies(exception -> {
                    assertThat(exception.getStatusCode().value()).isEqualTo(409);
                    assertThat(exception.getReason()).contains("\"Search\"", "Map Village");
                });
        assertThat(reload().phases()).containsExactly(SEARCH, HOMECOMING);

        save(1, new Phase(SEARCH.id(), "Quest"), FEAST);
        assertThat(reload().phases()).containsExactly(new Phase(SEARCH.id(), "Quest"), FEAST);
    }

    @Test
    void anOutdatedClientCannotRemoveANewPhase() {
        save(0, SEARCH);
        assertThatExceptionOfType(ResponseStatusException.class).isThrownBy(() -> save(0, HOMECOMING))
                .satisfies(exception -> assertThat(exception.getStatusCode().value()).isEqualTo(409));
        assertThat(reload().phases()).containsExactly(SEARCH);
    }

    @Test
    void onlyTheOwnerCanChangeThem() {
        assertThatExceptionOfType(AccessDeniedException.class)
                .isThrownBy(() -> projects.updateStory(projectId, "eve", new StoryData(0, List.of(SEARCH))));
    }

    private void assertRejected(Phase... phases) {
        assertThatIllegalArgumentException().isThrownBy(() -> save(0, phases));
    }

    private void save(long revision, Phase... phases) {
        projects.updateStory(projectId, "alex", new StoryData(revision, Arrays.asList(phases)));
    }

    private StoryData reload() {
        return projects.getProject(projectId, "alex").story();
    }
}
