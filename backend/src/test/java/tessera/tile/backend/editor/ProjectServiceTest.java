package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;
import static org.springframework.test.util.ReflectionTestUtils.setField;
import static org.springframework.transaction.support.TransactionSynchronization.STATUS_ROLLED_BACK;

import java.nio.file.Path;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionSynchronizationUtils;
import tessera.tile.backend.assets.AssetStorageConfig;
import tessera.tile.backend.auth.UserAccount;
import tessera.tile.backend.editor.EditorDtos.*;
import tessera.tile.backend.editor.model.*;

class ProjectServiceTest {
    private final ProjectRepository projects = mock();
    private final GameMapRepository maps = mock();
    private final TilesetRepository sprites = mock();
    private final EditorAccessService access = mock();
    private final AssetStorageConfig storage = mock();
    private final ProjectService service = new ProjectService(
            projects, maps, sprites, access, storage, new SpriteReferences(sprites), new SoundReferences(mock()), List.of());
    private final UserAccount owner = mock();
    private final ProjectEntity project = new ProjectEntity();
    private final EntryPointRequest entry = new EntryPointRequest(7L, 3, 2, null);

    @BeforeEach
    void setUp() {
        when(owner.getId()).thenReturn(2L);
        when(access.requireUser("alex")).thenReturn(owner);
        setField(project, "id", 1L);
        project.setOwner(owner);
        project.setName("World");
        when(access.requireOwnedProject(1L, "alex")).thenReturn(project);
        when(projects.save(any(ProjectEntity.class))).thenAnswer(call -> call.getArgument(0));
    }

    @Test
    void listsOnlyTheRequestedOwnersProjectsInRepositoryOrder() {
        var older = new ProjectEntity();
        older.setOwner(owner);
        older.setName("Atlas");
        when(projects.findByOwnerUsernameOrderByUpdatedAtDesc("alex")).thenReturn(List.of(project, older));

        assertThat(service.listProjects("alex")).extracting(ProjectResponse::name)
                .containsExactly("World", "Atlas");
    }

    @Test
    void propagatesDeniedAccessBeforeReadingUpdatingOrDeleting() {
        var denied = new AccessDeniedException("Denied");
        when(access.requireOwnedProject(1L, "other")).thenThrow(denied);
        assertThatThrownBy(() -> service.getProject(1L, "other")).isSameAs(denied);
        assertThatThrownBy(() -> service.updateEntryPoint(1L, "other", entry)).isSameAs(denied);
        assertThatThrownBy(() -> service.updatePlayerConfig(1L, "other", player())).isSameAs(denied);
        assertThatThrownBy(() -> service.deleteProject(1L, "other")).isSameAs(denied);
        verifyNoInteractions(projects, maps, sprites);
    }

    @Test
    void createUsesCurrentOwner() {
        var result = service.createProject("alex", new ProjectRequest(" Game ", " Info "));
        assertThat(result).isEqualTo(new ProjectResponse(null, 2L, "Game", "Info", null, null, EquipmentData.EMPTY, null, Map.of(), StoryData.EMPTY, null, null));
        verify(projects).save(argThat(p -> p.getOwner() == owner));
        verifyNoInteractions(maps, sprites);
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = "  ")
    void rejectsMissingNames(String name) {
        var invalid = new ProjectRequest(name, null);
        assertThatIllegalArgumentException().isThrownBy(() -> service.createProject("alex", invalid))
                .withMessage("Name is required.");
        verifyNoInteractions(projects);
    }

    @Test
    void getMapsAllStoredFields() {
        var created = Instant.EPOCH;
        var updated = created.plusSeconds(10);
        setField(project, "createdAt", created);
        setField(project, "updatedAt", updated);
        project.setDescription("Details");
        configureProject();
        assertThat(service.getProject(1L, "alex")).isEqualTo(new ProjectResponse(
                1L, 2L, "World", "Details", new EntryPointData(7L, 3, 2, null), config(), EquipmentData.EMPTY, null, Map.of(), StoryData.EMPTY, created, updated));
    }

    @Test
    void createStoresABlankDescriptionAsNone() {
        assertThat(service.createProject("alex", new ProjectRequest("Game", "  ")).description()).isNull();
    }

    @Test
    void entryPointAcceptsLastCell() {
        map(project);
        assertThat(service.updateEntryPoint(1L, "alex", entry).entryPoint()).isEqualTo(new EntryPointData(7L, 3, 2, null));
    }

    @Test
    void entryPointChangesAndClearsNothingElse() {
        configureProject();
        map(project);
        assertThat(service.updateEntryPoint(1L, "alex", new EntryPointRequest(7L, 0, 1, null))).isEqualTo(new ProjectResponse(
                1L, 2L, "World", null, new EntryPointData(7L, 0, 1, null), config(), EquipmentData.EMPTY, null, Map.of(), StoryData.EMPTY, null, null));
        assertThat(service.updateEntryPoint(1L, "alex", null)).isEqualTo(new ProjectResponse(
                1L, 2L, "World", null, null, config(), EquipmentData.EMPTY, null, Map.of(), StoryData.EMPTY, null, null));
    }

    @Test
    void entryPointKeepsTheDirection() {
        configureProject();
        map(project);
        var saved = service.updateEntryPoint(1L, "alex", new EntryPointRequest(7L, 0, 1, Facing.LEFT));
        assertThat(saved.entryPoint()).isEqualTo(new EntryPointData(7L, 0, 1, Facing.LEFT));
    }

    @Test
    void playerConfigChangesNothingElse() {
        configureProject();
        sprite(project, AssetType.CHARACTER);
        assertThat(service.updatePlayerConfig(1L, "alex", player())).isEqualTo(new ProjectResponse(
                1L, 2L, "World", null, new EntryPointData(7L, 3, 2, null), config(), EquipmentData.EMPTY, null, Map.of(), StoryData.EMPTY, null, null));
    }

    @Test
    void separateSettingsAreValidatedToo() {
        map(project);
        assertThatIllegalArgumentException()
                .isThrownBy(() -> service.updateEntryPoint(1L, "alex", new EntryPointRequest(7L, 4, 0, null)))
                .withMessageContaining("out of bounds");
        assertThatIllegalArgumentException().isThrownBy(() -> service.updatePlayerConfig(1L, "alex", player()))
                .withMessageContaining("Sprite 8 does not belong");
        verifyNoInteractions(projects);
    }

    @ParameterizedTest
    @CsvSource({"-1,0", "0,-1", "4,0", "0,3"})
    void rejectsCoordinatesOutsideMap(int x, int y) {
        map(project);
        reject(new EntryPointRequest(7L, x, y, null), "out of bounds");
    }

    @Test
    void rejectsMissingAndForeignMaps() {
        reject(entry, "Entry point map 7 does not belong");
        map(otherProject());
        reject(entry, "Entry point map 7 does not belong");
    }

    @Test
    void rejectsMissingForeignAndEnvironmentSprites() {
        var message = "Sprite 8 does not belong to this project or is not a character sprite.";
        rejectPlayer(message);
        sprite(otherProject(), AssetType.CHARACTER);
        rejectPlayer(message);
        sprite(project, AssetType.ENVIRONMENT);
        rejectPlayer(message);
    }

    @Test
    void rejectsAnEffectSpriteForThePlayer() {
        var puff = new TilesetEntity();
        puff.setProject(project);
        puff.setName("Puff");
        puff.setAssetType(AssetType.CHARACTER);
        puff.setMetadata(Map.of("category", "effect"));
        when(sprites.findById(8L)).thenReturn(Optional.of(puff));
        rejectPlayer("\"Puff\" is an effect sprite. Choose a character sprite.");
    }

    private Path createImage(Path root, long id) {
        when(storage.ensureBasePath()).thenReturn(root);
        String url = new TilesetImageStorage(storage).createBlankImage(id, 8, 8);
        return root.resolve(url.substring("/assets/".length()));
    }

    @AfterEach
    void clearSynchronization() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void deletesOnlyOwnedFilesAfterCommit(@TempDir Path root) {
        Path first = createImage(root, 1);
        Path second = createImage(root, 2);
        TransactionSynchronizationManager.initSynchronization();
        service.deleteProject(1L, "alex");
        verify(access).requireOwnedProject(1L, "alex");
        verify(projects).delete(project);
        verifyNoMoreInteractions(access, projects, maps, sprites);
        assertThat(first).exists();
        TransactionSynchronizationUtils.triggerAfterCommit();
        assertThat(root.resolve("projects/1")).doesNotExist();
        assertThat(second).exists();
    }

    @Test
    void rollbackKeepsImages(@TempDir Path root) {
        Path image = createImage(root, 1);
        TransactionSynchronizationManager.initSynchronization();
        service.deleteProject(1L, "alex");
        TransactionSynchronizationUtils.triggerAfterCompletion(STATUS_ROLLED_BACK);
        assertThat(image).exists();
    }

    @Test
    void deniedDeletionSchedulesNothing(@TempDir Path root) {
        Path image = createImage(root, 1);
        when(access.requireOwnedProject(1L, "other")).thenThrow(new AccessDeniedException("Denied"));
        TransactionSynchronizationManager.initSynchronization();
        assertThatThrownBy(() -> service.deleteProject(1L, "other")).isInstanceOf(AccessDeniedException.class);
        assertThat(TransactionSynchronizationManager.getSynchronizations()).isEmpty();
        assertThat(image).exists();
    }

    @Test
    void missingDirectoryIsHarmless(@TempDir Path root) {
        Path second = createImage(root, 2);
        TransactionSynchronizationManager.initSynchronization();
        service.deleteProject(1L, "alex");
        TransactionSynchronizationUtils.triggerAfterCommit();
        assertThat(second).exists();
    }

    @Test
    @ExtendWith(OutputCaptureExtension.class)
    void reportsCleanupFailureWithoutFailingCommit(CapturedOutput output) {
        when(storage.ensureBasePath()).thenThrow(new IllegalStateException("Storage unavailable"));
        TransactionSynchronizationManager.initSynchronization();
        service.deleteProject(1L, "alex");
        TransactionSynchronizationUtils.triggerAfterCommit();
        assertThat(output.getAll()).contains("Failed to remove files for deleted project 1");
    }

    private void reject(EntryPointRequest request, String reason) {
        assertThatIllegalArgumentException().isThrownBy(() -> service.updateEntryPoint(1L, "alex", request))
                .withMessageContaining(reason);
        verifyNoInteractions(projects);
    }

    private void rejectPlayer(String reason) {
        assertThatIllegalArgumentException().isThrownBy(() -> service.updatePlayerConfig(1L, "alex", player()))
                .withMessageContaining(reason);
        verifyNoInteractions(projects);
    }

    private PlayerConfigRequest player() {
        return new PlayerConfigRequest(8L, 2.5, 0.4, 1.5, new CollisionBoxRequest(8, 6, 1, 2), null, null, null);
    }

    private PlayerConfigData config() {
        return new PlayerConfigData(8L, 2.5, 0.4, 1.5, new CollisionBoxData(8, 6, 1, 2), null, null, null);
    }

    private void configureProject() {
        project.setEntryPoint(new EntryPointData(7L, 3, 2, null));
        project.setPlayerConfig(config());
    }

    private ProjectEntity otherProject() {
        var other = new ProjectEntity();
        setField(other, "id", 99L);
        return other;
    }

    private void map(ProjectEntity parent) {
        var map = new GameMapEntity();
        map.setProject(parent);
        map.setWidth(4);
        map.setHeight(3);
        when(maps.findById(7L)).thenReturn(Optional.of(map));
    }

    private void sprite(ProjectEntity parent, AssetType type) {
        var sprite = new TilesetEntity();
        sprite.setProject(parent);
        sprite.setAssetType(type);
        when(sprites.findById(8L)).thenReturn(Optional.of(sprite));
    }
}
