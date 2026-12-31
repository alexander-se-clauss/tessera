package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static tessera.tile.backend.editor.SpriteActionValidationTest.action;
import static tessera.tile.backend.editor.SpriteActionValidationTest.part;
import static tessera.tile.backend.editor.SpriteActionValidationTest.metadata;
import static tessera.tile.backend.editor.SpriteActionValidationTest.step;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tessera.tile.backend.editor.tileset.TilesetService;
import tessera.tile.backend.editor.EditorDtos.CollisionBoxRequest;
import tessera.tile.backend.editor.EditorDtos.PlayerConfigRequest;
import tessera.tile.backend.editor.EditorDtos.PlayerSetupRequest;
import tessera.tile.backend.editor.EditorDtos.ProjectResponse;
import tessera.tile.backend.editor.model.AssetType;
import tessera.tile.backend.editor.model.EquipmentData;
import tessera.tile.backend.editor.model.EquipmentData.ActionSet;
import tessera.tile.backend.editor.model.EquipmentData.Area;
import tessera.tile.backend.editor.model.EquipmentData.Behavior;
import tessera.tile.backend.editor.model.EquipmentData.Icon;
import tessera.tile.backend.editor.model.EquipmentData.Item;
import tessera.tile.backend.editor.model.LoadoutData;
import tessera.tile.backend.editor.model.LoadoutData.Binding;
import tessera.tile.backend.editor.model.SpriteFrameData;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetRequest;

/** Items, action sets, sprite actions and the loadout in the database. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password=",
        "asset.storage.base-path=target/test-assets"
})
class EquipmentPostgresTest {
    private static final SpriteFrameData FRAME = new SpriteFrameData(0, 0, 1, 1, 0, 0, 3, 4, 6, 11, 150);
    private static final ActionSet STRIKE = new ActionSet("strike", "Strike",
            new Behavior("directional_contact", "sharp", 2, Map.of("r", new Area(-4, 3, 6, 11))));
    private static final LoadoutData LOADOUT = loadout("swing", List.of("sword", "hammer"), null, "hammer");

    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired private ProjectService projects;
    @Autowired private TilesetService tilesets;
    @Autowired private JdbcTemplate jdbc;

    private long projectId;
    private long heroId;
    private long weaponsId;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @BeforeEach
    void setUp() {
        jdbc.update("TRUNCATE user_account CASCADE");
        projectId = project("alex");
        weaponsId = tilesets.createTileset(projectId, "alex", sprite("Weapons", Map.of())).id();
        heroId = tilesets.createTileset(projectId, "alex", sprite("Hero", heroActions())).id();
    }

    @Test
    void aProjectStartsWithoutItems() {
        assertThat(reload().equipment()).isEqualTo(EquipmentData.EMPTY);
        assertThat(jdbc.queryForObject("SELECT equipment FROM project WHERE id = ?", String.class, projectId)).isNull();
    }

    @Test
    void readsPlayersFromBeforeTheMigration() {
        jdbc.update("""
                UPDATE project SET player_config = jsonb_build_object('spriteId', ?::bigint, 'moveSpeed', 3, 'pushDuration', 0.15, 'invincibleDuration', 0.8,
                    'collisionBox', '{"width":8,"height":6,"offsetX":1,"offsetY":2}'::jsonb)
                WHERE id = ?""", heroId, projectId);
        assertThat(reload().playerConfig().loadout()).isNull();
        assertThat(reload().playerConfig().moveSpeed()).isEqualTo(3);
    }

    @Test
    void storesSharedSetsIconsAndSlots() {
        save(equipment(0, "Sword"), LOADOUT);
        assertThat(reload().equipment()).isEqualTo(equipment(1, "Sword"));
        assertThat(reload().playerConfig().loadout()).isEqualTo(LOADOUT);

        save(equipment(1, "Blade"), LOADOUT);
        assertThat(reload().equipment()).isEqualTo(equipment(2, "Blade"));
        assertThat(reload().playerConfig().loadout()).isEqualTo(LOADOUT);
    }

    @Test
    void readsItemsFromBeforeTheSwimSkill() {
        save(equipment(0, "Sword"), LOADOUT);
        jdbc.update("UPDATE project SET equipment = (equipment::jsonb #- '{items,2,grantsSwimming}') WHERE id = ?", projectId);
        assertThat(reload().equipment().items()).extracting(Item::grantsSwimming).containsOnlyNulls();
    }

    @Test
    void storesActionsOfASpriteAsTheyWereSent() {
        assertThat(tilesets.getTileset(heroId, "alex").metadata()).isEqualTo(heroActions());
    }

    @Test
    void otherClientsKeepTheLoadoutAndTheEquipment() {
        save(equipment(0, "Sword"), LOADOUT);
        projects.updatePlayerConfig(projectId, "alex", player(5, null));
        projects.updateEntryPoint(projectId, "alex", null);

        assertThat(reload().playerConfig().moveSpeed()).isEqualTo(5);
        assertThat(reload().playerConfig().loadout()).isEqualTo(LOADOUT);
        assertThat(reload().equipment()).isEqualTo(equipment(1, "Sword"));
    }

    @Test
    void rejectsOutdatedEquipment() {
        save(equipment(0, "Sword"), LOADOUT);
        assertThatThrownBy(() -> save(equipment(0, "Old"), LOADOUT))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("409");
        assertThat(reload().equipment()).isEqualTo(equipment(1, "Sword"));
    }

    @Test
    void onlyOneOfTwoParallelSavesSucceeds() throws Exception {
        var barrier = new CyclicBarrier(2);
        Callable<Boolean> save = () -> {
            barrier.await();
            try {
                save(equipment(0, "Sword"), LOADOUT);
                return true;
            } catch (ResponseStatusException conflict) {
                return false;
            }
        };
        try (var executor = Executors.newFixedThreadPool(2)) {
            var results = executor.invokeAll(List.of(save, save));
            assertThat(List.of(results.get(0).get(), results.get(1).get())).containsExactlyInAnyOrder(true, false);
        }
        assertThat(reload().equipment().revision()).isEqualTo(1);
    }

    @Test
    void anInvalidLoadoutAlsoRejectsTheEquipment() {
        assertThatIllegalArgumentException().isThrownBy(() -> save(equipment(0, "Sword"), loadout("other", List.of(), null, null)))
                .withMessageContaining("does not have the chosen animation");
        assertThatIllegalArgumentException().isThrownBy(() -> save(EquipmentData.EMPTY, LOADOUT))
                .withMessageContaining("action set that does not exist");
        assertThat(reload().equipment()).isEqualTo(EquipmentData.EMPTY);
        assertThat(reload().playerConfig()).isNull();
    }

    @Test
    void aRemovedItemCannotStayInTheStoredLoadout() {
        save(equipment(0, "Sword"), LOADOUT);
        assertThatIllegalArgumentException()
                .isThrownBy(() -> save(new EquipmentData(1, List.of(), List.of(STRIKE)), null))
                .withMessageContaining("owns an item that does not exist");
    }

    @Test
    void keepsStoredReferencesToDeletedAssetsButAcceptsNoNewOnes() {
        save(equipment(0, "Sword"), LOADOUT);
        // The API refuses this since TESS-525, but it was possible before.
        jdbc.update("DELETE FROM tileset WHERE id = ?", weaponsId);
        tilesets.updateTileset(heroId, "alex", sprite("Hero 2", heroActions()));
        save(equipment(1, "Renamed"), LOADOUT);
        assertThat(reload().equipment().items().getFirst().icon().spriteId()).isEqualTo(weaponsId);

        // The animation is gone, too. Its binding stays until the user repairs it.
        tilesets.updateTileset(heroId, "alex", sprite("Hero 3", Map.of()));
        save(equipment(2, "Again"), LOADOUT);
        assertThat(reload().playerConfig().loadout()).isEqualTo(LOADOUT);

        assertThatIllegalArgumentException()
                .isThrownBy(() -> tilesets.updateTileset(heroId, "alex", sprite("Hero", heroActions())))
                .withMessageContaining("Sprite %d does not belong".formatted(weaponsId));
    }

    @Test
    void rejectsSpritesOfOtherProjects() {
        long otherProject = project("other");
        long foreign = tilesets.createTileset(otherProject, "other", sprite("Foreign", Map.of())).id();
        var icon = new EquipmentData(0, List.of(new Item("a", "A", new Icon(foreign, FRAME), null, null)), List.of());
        assertThatIllegalArgumentException().isThrownBy(() -> save(icon, null)).withMessageContaining("does not belong");
        assertThatIllegalArgumentException()
                .isThrownBy(() -> tilesets.createTileset(projectId, "alex", sprite("Thief", actions(foreign))))
                .withMessageContaining("does not belong");
        assertThatThrownBy(() -> projects.updatePlayerSetup(projectId, "other", new PlayerSetupRequest(player(1, null), EquipmentData.EMPTY)))
                .isInstanceOf(AccessDeniedException.class);
    }

    private EquipmentData equipment(long revision, String swordName) {
        return new EquipmentData(revision, List.of(
                new Item("sword", swordName, new Icon(weaponsId, FRAME), "strike", null),
                new Item("hammer", "Hammer", null, "strike", null),
                new Item("charm", "Charm", null, null, true)), List.of(STRIKE));
    }

    private static LoadoutData loadout(String spriteActionId, List<String> owned, String... slots) {
        return new LoadoutData(List.of(new Binding("strike", spriteActionId)), owned, Arrays.asList(slots));
    }

    private Map<String, Object> heroActions() {
        return actions(weaponsId);
    }

    private static Map<String, Object> actions(long artId) {
        return metadata(action("'up':{'steps':[" + step("u") + "]},"
                + "'right':{'steps':[" + step("r", part(artId, -5, "back")) + "]},'left':{'mirrorOf':'right'}"));
    }

    private static TilesetRequest sprite(String name, Map<String, Object> metadata) {
        return new TilesetRequest(name, "data:image/png;base64,AA==", AssetType.CHARACTER, null, 16, 16, 1, 1, 0, 0, metadata);
    }

    private PlayerConfigRequest player(double moveSpeed, LoadoutData loadout) {
        return new PlayerConfigRequest(heroId, moveSpeed, 0.15, 0.8, new CollisionBoxRequest(8, 6, 1, 2), null, null, loadout);
    }

    private void save(EquipmentData equipment, LoadoutData loadout) {
        projects.updatePlayerSetup(projectId, "alex", new PlayerSetupRequest(player(1, loadout), equipment));
    }

    private ProjectResponse reload() {
        return StoredProjects.find(projects, projectId, "alex");
    }

    private long project(String username) {
        Long userId = jdbc.queryForObject(
                "INSERT INTO user_account (username, password_hash, role) VALUES (?, '-', 'USER') RETURNING id", Long.class, username);
        return jdbc.queryForObject("INSERT INTO project (owner_id, name) VALUES (?, 'Project') RETURNING id", Long.class, userId);
    }
}
