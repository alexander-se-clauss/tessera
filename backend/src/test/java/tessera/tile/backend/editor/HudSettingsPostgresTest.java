package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tessera.tile.backend.editor.tileset.TilesetService;
import tessera.tile.backend.editor.EditorDtos.CollisionBoxRequest;
import tessera.tile.backend.editor.EditorDtos.EntryPointRequest;
import tessera.tile.backend.editor.EditorDtos.PlayerConfigRequest;
import tessera.tile.backend.editor.EditorDtos.PlayerSetupRequest;
import tessera.tile.backend.editor.EditorDtos.ProjectRequest;
import tessera.tile.backend.editor.EditorDtos.ProjectResponse;
import tessera.tile.backend.editor.model.AssetType;
import tessera.tile.backend.editor.model.EntryPointData;
import tessera.tile.backend.editor.model.EquipmentData;
import tessera.tile.backend.editor.model.EquipmentData.Icon;
import tessera.tile.backend.editor.model.HudSettingsData;
import tessera.tile.backend.editor.model.HudSettingsData.Icons;
import tessera.tile.backend.editor.model.SpriteFrameData;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetRequest;

/** The settings of the HUD in the database, next to the other settings. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password=",
        "asset.storage.base-path=target/test-assets"
})
class HudSettingsPostgresTest {
    private static final SpriteFrameData FRAME = new SpriteFrameData(1, 0, 1, 1, 0, 0, 3, 4, 6, 11, 150);

    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired private ProjectService projects;
    @Autowired private TilesetService tilesets;
    @Autowired private JdbcTemplate jdbc;

    private long projectId;
    private long otherProjectId;
    private long iconsId;
    private long heroId;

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
        otherProjectId = project("other");
        iconsId = sprite(projectId, "alex", AssetType.CHARACTER);
        heroId = sprite(projectId, "alex", AssetType.CHARACTER);
    }

    @Test
    void projectsFromBeforeUseTheBuiltInHud() {
        assertThat(reload().hudSettings()).isNull();
    }

    @Test
    void storesOnlyWhatWasChosen() {
        var partial = settings(null, new Icon(iconsId, FRAME));
        assertThat(save(partial).hudSettings()).isEqualTo(partial);
        assertThat(reload().hudSettings()).isEqualTo(partial);

        var icon = new Icon(iconsId, FRAME);
        var complete = new HudSettingsData(new Icons(icon, icon, icon, icon, icon, icon), true, false, true, true, false);
        save(complete);
        assertThat(reload().hudSettings()).isEqualTo(complete);
        assertThat(projects.getProject(otherProjectId, "other").hudSettings()).isNull();
    }

    @Test
    void readsSettingsWithMissingValues() {
        jdbc.update("UPDATE project SET hud_settings = '{\"showKeys\": false}' WHERE id = ?", projectId);
        assertThat(reload().hudSettings()).isEqualTo(new HudSettingsData(null, null, null, false, null, null));
    }

    @Test
    void aResetRemovesTheStoredSettings() {
        save(settings(false, new Icon(iconsId, FRAME)));
        assertThat(save(null).hudSettings()).isNull();
        assertThat(jdbc.queryForObject("SELECT hud_settings FROM project WHERE id = ?", String.class, projectId)).isNull();
    }

    @Test
    void theOtherSettingsAreIndependent() {
        long mapId = jdbc.queryForObject("""
                INSERT INTO game_map (project_id, name, width, height, tile_width, tile_height, layers)
                VALUES (?, 'Map', 5, 4, 16, 16, '[]') RETURNING id
                """, Long.class, projectId);
        var hud = settings(false, new Icon(iconsId, FRAME));
        projects.updateEntryPoint(projectId, "alex", new EntryPointRequest(mapId, 1, 2, null));
        projects.updatePlayerConfig(projectId, "alex", player(3));
        save(hud);
        assertThat(reload().entryPoint()).isEqualTo(new EntryPointData(mapId, 1, 2, null));
        assertThat(reload().playerConfig().moveSpeed()).isEqualTo(3);

        projects.updateEntryPoint(projectId, "alex", null);
        projects.updatePlayerConfig(projectId, "alex", player(4));
        projects.updatePlayerSetup(projectId, "alex", new PlayerSetupRequest(player(5), EquipmentData.EMPTY));
        projects.updateProject(projectId, "alex", new ProjectRequest("Renamed", null, null, null, null));
        assertThat(reload().hudSettings()).isEqualTo(hud);

        save(null);
        assertThat(reload().name()).isEqualTo("Renamed");
        assertThat(reload().equipment().revision()).isEqualTo(1);
    }

    @Test
    void rejectsSpritesThatDoNotBelongToTheProject() {
        long foreign = sprite(otherProjectId, "other", AssetType.CHARACTER);
        long tileset = sprite(projectId, "alex", AssetType.ENVIRONMENT);
        for (long spriteId : new long[]{foreign, tileset, 999_999}) {
            assertThatIllegalArgumentException().isThrownBy(() -> save(settings(null, new Icon(spriteId, FRAME))))
                    .withMessageContaining("Sprite %d does not belong".formatted(spriteId));
        }
        assertThatIllegalArgumentException().isThrownBy(() -> save(settings(null, new Icon(iconsId, null))))
                .withMessageContaining("needs a sprite and a frame");
        assertThat(reload().hudSettings()).isNull();
    }

    @Test
    void onlyTheOwnerCanChangeThem() {
        assertThatThrownBy(() -> projects.updateHudSettings(projectId, "other", settings(false, null)))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> projects.updateHudSettings(projectId, "other", null)).isInstanceOf(AccessDeniedException.class);
        assertThat(reload().hudSettings()).isNull();
    }

    @Test
    void aDeletedSpriteBlocksNeitherLoadingNorSavingNorAReset() {
        var hud = settings(null, new Icon(iconsId, FRAME));
        save(hud);
        tilesets.deleteTileset(iconsId, "alex");
        assertThat(reload().hudSettings()).isEqualTo(hud);

        var changed = settings(false, new Icon(iconsId, FRAME));
        save(changed);
        assertThat(reload().hudSettings()).isEqualTo(changed);

        save(null);
        assertThatIllegalArgumentException().isThrownBy(() -> save(hud)).withMessageContaining("does not belong");
    }

    private static HudSettingsData settings(Boolean showKeys, Icon rupee) {
        return new HudSettingsData(rupee == null ? null : new Icons(null, null, null, rupee, null, null), null, null, showKeys, null, null);
    }

    private ProjectResponse save(HudSettingsData settings) {
        return projects.updateHudSettings(projectId, "alex", settings);
    }

    private ProjectResponse reload() {
        return projects.getProject(projectId, "alex");
    }

    private PlayerConfigRequest player(double moveSpeed) {
        return new PlayerConfigRequest(heroId, moveSpeed, null, null, new CollisionBoxRequest(8, 6, 1, 2), null, null, null);
    }

    private long sprite(long project, String username, AssetType type) {
        return tilesets.createTileset(project, username,
                new TilesetRequest("Icons", "data:image/png;base64,AA==", type, null, 16, 16, 1, 1, 0, 0, Map.of())).id();
    }

    private long project(String username) {
        Long userId = jdbc.queryForObject(
                "INSERT INTO user_account (username, password_hash, role) VALUES (?, '-', 'USER') RETURNING id", Long.class, username);
        return jdbc.queryForObject("INSERT INTO project (owner_id, name) VALUES (?, 'Project') RETURNING id", Long.class, userId);
    }
}
