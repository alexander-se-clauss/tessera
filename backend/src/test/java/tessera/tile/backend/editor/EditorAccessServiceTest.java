package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.repository.CrudRepository;
import org.springframework.security.access.AccessDeniedException;
import tessera.tile.backend.auth.UserAccount;
import tessera.tile.backend.common.NotFoundException;
import tessera.tile.backend.editor.model.*;

class EditorAccessServiceTest {
    private final ProjectRepository projects = mock();
    private final GameMapRepository maps = mock();
    private final TilesetRepository tilesets = mock();
    private final MapEventRepository events = mock();
    private final AssetImportRepository imports = mock();
    private final MapGroupRepository groups = mock();
    private final ObjectTypeRepository types = mock();
    private final EnemyTypeRepository enemyTypes = mock();
    private final EditorAccessService access = new EditorAccessService(
            mock(), projects, maps, tilesets, events, imports, groups, types, enemyTypes);
    private final ProjectEntity project = new ProjectEntity();
    private final GameMapEntity map = new GameMapEntity();

    @BeforeEach
    void setUp() {
        var owner = mock(UserAccount.class);
        when(owner.getUsername()).thenReturn("alex");
        project.setOwner(owner);
        map.setProject(project);
    }

    @Test
    void projectOwnership() {
        check(projects, 1L, project, user -> access.requireOwnedProject(1L, user),
                "Project was not found.", "You do not have access to this project.");
    }

    @Test
    void mapOwnership() {
        check(maps, 2L, map, user -> access.requireOwnedMap(2L, user),
                "Map was not found.", "You do not have access to this map.");
    }

    @Test
    void groupOwnership() {
        var group = new MapGroupEntity();
        group.setProject(project);
        check(groups, 3L, group, user -> access.requireOwnedMapGroup(3L, user),
                "Map group was not found.", "You do not have access to this map group.");
    }

    @Test
    void tilesetOwnership() {
        var tileset = new TilesetEntity();
        tileset.setProject(project);
        check(tilesets, 4L, tileset, user -> access.requireOwnedTileset(4L, user),
                "Tileset was not found.", "You do not have access to this tileset.");
    }

    @Test
    void eventOwnershipThroughMap() {
        var event = new MapEventEntity();
        event.setMap(map);
        check(events, 5L, event, user -> access.requireOwnedEvent(5L, user),
                "Event was not found.", "You do not have access to this event.");
    }

    @Test
    void importOwnership() {
        var asset = new AssetImportEntity();
        asset.setProject(project);
        check(imports, 6L, asset, user -> access.requireOwnedAssetImport(6L, user),
                "Asset import was not found.", "You do not have access to this asset import.");
    }

    @Test
    void objectTypeOwnership() {
        var type = new ObjectTypeEntity();
        type.setProject(project);
        var id = UUID.randomUUID();
        check(types, id, type, user -> access.requireOwnedObjectType(id, user),
                "Object type was not found.", "You do not have access to this object type.");
    }

    @Test
    void enemyTypeOwnership() {
        var type = new EnemyTypeEntity();
        type.setProject(project);
        var id = UUID.randomUUID();
        check(enemyTypes, id, type, user -> access.requireOwnedEnemyType(id, user),
                "Enemy type was not found.", "You do not have access to this enemy type.");
    }

    private <T, ID> void check(CrudRepository<T, ID> repository, ID id, T entity,
                               Function<String, T> lookup, String missing, String denied) {
        when(repository.findById(id)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> lookup.apply("alex"))
                .isExactlyInstanceOf(NotFoundException.class).hasMessage(missing);

        when(repository.findById(id)).thenReturn(Optional.of(entity));
        assertThat(lookup.apply("alex")).isSameAs(entity);
        assertThatThrownBy(() -> lookup.apply("Alex"))
                .isExactlyInstanceOf(AccessDeniedException.class).hasMessage(denied);
    }
}
