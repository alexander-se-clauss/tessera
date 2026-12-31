package tessera.tile.backend.editor.audio;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tessera.tile.backend.editor.EditorDtos.CollisionBoxRequest;
import tessera.tile.backend.editor.EditorDtos.EnemyConfigRequest;
import tessera.tile.backend.editor.EditorDtos.EnemyMovementRequest;
import tessera.tile.backend.editor.EditorDtos.EnemyTypeRequest;
import tessera.tile.backend.editor.EditorDtos.EventRequest;
import tessera.tile.backend.editor.EditorDtos.MapCreateRequest;
import tessera.tile.backend.editor.EditorDtos.MapGroupRequest;
import tessera.tile.backend.editor.EditorDtos.MapGroupResponse;
import tessera.tile.backend.editor.EditorDtos.MapResponse;
import tessera.tile.backend.editor.EditorDtos.PlayerConfigRequest;
import tessera.tile.backend.editor.EditorDtos.PlayerSetupRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetGroupRequest;
import tessera.tile.backend.editor.tileset.TilesetDtos.TilesetRequest;
import tessera.tile.backend.editor.EnemyTypeService;
import tessera.tile.backend.editor.MapEventService;
import tessera.tile.backend.editor.MapGroupService;
import tessera.tile.backend.editor.MapService;
import tessera.tile.backend.editor.ProjectService;
import tessera.tile.backend.editor.StoredProjects;
import tessera.tile.backend.editor.tileset.TilesetService;
import tessera.tile.backend.editor.audio.AudioDtos.AudioClipResponse;
import tessera.tile.backend.editor.model.AssetType;
import tessera.tile.backend.editor.model.AudioKind;
import tessera.tile.backend.editor.model.EnemyMovementType;
import tessera.tile.backend.editor.model.EquipmentData;
import tessera.tile.backend.editor.model.MapEventType;

/** The sounds of the cues of a project. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password="
})
class ProjectSoundsPostgresTest {
    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");
    @TempDir private static Path root;

    @Autowired private ProjectService projects;
    @Autowired private AudioClipService clips;
    @Autowired private MapService maps;
    @Autowired private MapGroupService groups;
    @Autowired private MapEventService events;
    @Autowired private EnemyTypeService enemyTypes;
    @Autowired private TilesetService tilesets;
    @Autowired private JdbcTemplate jdbc;

    private long projectId;
    private long otherProjectId;

    @DynamicPropertySource
    static void environment(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("asset.storage.base-path", () -> root.toString());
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
    void projectsFromBeforeHaveNoSounds() {
        assertThat(reload()).isEmpty();
    }

    @Test
    void storesAllCuesAndReplacesThem() {
        var sounds = Map.of("rupee", clip(projectId).reference(), "swing", "bundled:swing-1", "footstep", "off");
        assertThat(save(sounds)).isEqualTo(sounds);
        assertThat(reload()).isEqualTo(sounds);

        projects.updateEntryPoint(projectId, "alex", null);
        assertThat(reload()).isEqualTo(sounds);

        save(Map.of("swing", "off"));
        assertThat(reload()).isEqualTo(Map.of("swing", "off"));
        save(Map.of());
        assertThat(reload()).isEmpty();
    }

    @Test
    void rejectsUnknownReferencesAndNames() {
        String foreign = clip(otherProjectId).reference();
        for (String choice : new String[] {
                foreign, "custom:00000000-0000-0000-0000-000000000000", "custom:1", "bundled:", "bundled:../a", "/assets/a.mp3", ""}) {
            assertThatIllegalArgumentException().as(choice).isThrownBy(() -> save(Map.of("rupee", choice)));
        }
        var missing = new HashMap<String, String>();
        missing.put("rupee", null);
        assertThatIllegalArgumentException().isThrownBy(() -> save(missing));
        assertThatIllegalArgumentException().isThrownBy(() -> save(Map.of("no name", "off")));
        assertThat(reload()).isEmpty();
    }

    @Test
    void onlyTheOwnerCanChangeThem() {
        assertThatExceptionOfType(AccessDeniedException.class)
                .isThrownBy(() -> projects.updateSounds(projectId, "eve", Map.of("rupee", "off")));
    }

    @Test
    void aClipOfACueCannotBeDeleted() {
        AudioClipResponse clip = clip(projectId);
        save(Map.of("enemyHurt", clip.reference(), "rupee", clip.reference()));
        assertThatExceptionOfType(ResponseStatusException.class)
                .isThrownBy(() -> clips.deleteClip(clip.id(), "alex"))
                .satisfies(exception -> assertThat(exception.getReason()).contains("\"enemy hurt\"", "\"rupee\""));

        save(Map.of());
        clips.deleteClip(clip.id(), "alex");
        assertThat(clips.listClips(projectId, "alex")).isEqualTo(List.of());
    }

    @Test
    void aStoredReferenceWithoutAClipDoesNotBlockOtherChanges() {
        AudioClipResponse clip = clip(projectId);
        save(Map.of("rupee", clip.reference()));
        jdbc.update("DELETE FROM audio_clip");
        var changed = Map.of("rupee", clip.reference(), "swing", "off");
        save(changed);
        assertThat(reload()).isEqualTo(changed);
    }

    @Test
    void mapsAndGroupsHaveTheirOwnMusic() {
        AudioClipResponse song = clip(projectId);
        MapResponse map = maps.createMap(projectId, "alex", new MapCreateRequest("Cave", 5, 4, null, null, null, null, null));
        MapGroupResponse group = groups.createMapGroup(projectId, "alex", new MapGroupRequest("World", "world", false, null, null));
        assertThat(map.music()).isNull();
        assertThat(group.music()).isNull();

        MapResponse changed = maps.updateMapMusic(map.id(), "alex", "off");
        assertThat(changed.music()).isEqualTo("off");
        // Otherwise, unsaved changes of the map would have a conflict.
        assertThat(changed.version()).isEqualTo(map.version());
        groups.updateGroupMusic(group.id(), "alex", song.reference());
        // An older client does not know the music.
        assertThat(groups.updateMapGroup(group.id(), "alex", new MapGroupRequest("Kingdom", "world", false, 5, 5)).music())
                .isEqualTo(song.reference());

        maps.updateMapMusic(map.id(), "alex", song.reference());
        assertThatExceptionOfType(ResponseStatusException.class)
                .isThrownBy(() -> clips.deleteClip(song.id(), "alex"))
                .satisfies(exception -> assertThat(exception.getReason()).contains("Map group \"Kingdom\"", "Map \"Cave\""));

        maps.updateMapMusic(map.id(), "alex", null);
        groups.updateGroupMusic(group.id(), "alex", null);
        assertThat(maps.getMap(map.id(), "alex").music()).isNull();
        clips.deleteClip(song.id(), "alex");
    }

    @Test
    void aMapHasItsOwnFightMusic() {
        AudioClipResponse song = clip(projectId);
        MapResponse map = maps.createMap(projectId, "alex", new MapCreateRequest("Cave", 5, 4, null, null, null, null, null));
        assertThat(map.fightMusic()).isEqualTo("off");

        MapResponse changed = maps.updateMapFightMusic(map.id(), "alex", song.reference());
        assertThat(changed.fightMusic()).isEqualTo(song.reference());
        assertThat(changed.music()).isNull();
        assertThat(changed.version()).isEqualTo(map.version());
        assertThatExceptionOfType(ResponseStatusException.class)
                .isThrownBy(() -> clips.deleteClip(song.id(), "alex"))
                .satisfies(exception -> assertThat(exception.getReason()).contains("Map \"Cave\""));

        maps.updateMapFightMusic(map.id(), "alex", null);
        assertThat(maps.getMap(map.id(), "alex").fightMusic()).isNull();
        clips.deleteClip(song.id(), "alex");
    }

    @Test
    void aMapFromBeforeKeepsTheBattleMusicOfTheProject() {
        long mapId = maps.createMap(projectId, "alex", new MapCreateRequest("Cave", 5, 4, null, null, null, null, null)).id();
        // The column is new, and the migration does not fill it.
        jdbc.update("UPDATE game_map SET fight_music = DEFAULT WHERE id = ?", mapId);
        assertThat(maps.getMap(mapId, "alex").fightMusic()).isNull();
    }

    @Test
    void aClipOfASoundEventCannotBeDeleted() {
        AudioClipResponse song = clip(projectId);
        String foreign = clip(otherProjectId).reference();
        long mapId = maps.createMap(projectId, "alex", new MapCreateRequest("Cave", 5, 4, null, null, null, null, null)).id();
        assertThatIllegalArgumentException().isThrownBy(() -> events.createEvent(mapId, "alex", soundEvent(foreign)));
        assertThatIllegalArgumentException().isThrownBy(() -> events.createEvent(mapId, "alex", soundEvent(7)));

        long eventId = events.createEvent(mapId, "alex", soundEvent(song.reference())).id();
        assertThatExceptionOfType(ResponseStatusException.class)
                .isThrownBy(() -> clips.deleteClip(song.id(), "alex"))
                .satisfies(exception -> assertThat(exception.getReason()).contains("event on the map \"Cave\""));

        events.updateEvent(eventId, "alex", soundEvent("off"));
        clips.deleteClip(song.id(), "alex");
    }

    @Test
    void aClipOfAFightCannotBeDeleted() {
        AudioClipResponse song = clip(projectId);
        MapResponse map = maps.createMap(projectId, "alex", new MapCreateRequest("Cave", 5, 4, null, null, null, null, null));
        jdbc.update("UPDATE game_map SET enemies = jsonb_build_array(jsonb_build_object('music', ?::text)) WHERE id = ?", song.reference(), map.id());
        assertThatExceptionOfType(ResponseStatusException.class)
                .isThrownBy(() -> clips.deleteClip(song.id(), "alex"))
                .satisfies(exception -> assertThat(exception.getReason()).contains("An enemy or event on the map \"Cave\""));
    }

    @Test
    void anEnemyTypeAndAnItemActionKeepTheirClips() {
        long sprite = tilesets.createTileset(projectId, "alex", new TilesetRequest(
                "Sprite", "data:image/png;base64,AA==", AssetType.CHARACTER, null, null, null, null, null, null, null, null)).id();
        String foreign = clip(otherProjectId).reference();
        AudioClipResponse roar = clip(projectId);
        AudioClipResponse swing = clip(projectId);
        assertThatIllegalArgumentException().isThrownBy(() -> enemyTypes.createEnemyType(projectId, "alex", slime(sprite, Map.of("enemyHurt", foreign))));
        assertThatIllegalArgumentException().isThrownBy(() -> enemyTypes.createEnemyType(projectId, "alex", slime(sprite, Map.of("Not a cue", "off"))));
        assertThatIllegalArgumentException().isThrownBy(() -> projects.updatePlayerSetup(projectId, "alex", sword(sprite, 0, Map.of("swing", foreign))));

        var slime = enemyTypes.createEnemyType(projectId, "alex", slime(sprite, Map.of("enemyHurt", roar.reference())));
        assertThat(enemyTypes.listEnemyTypes(projectId, "alex").getFirst().config().sounds()).containsExactly(Map.entry("enemyHurt", roar.reference()));
        projects.updatePlayerSetup(projectId, "alex", sword(sprite, 0, Map.of("swing", swing.reference())));
        assertInUse(roar, "Enemy \"Slime\"");
        assertInUse(swing, "Item action \"Slash\"");

        enemyTypes.updateEnemyType(slime.id(), "alex", slime(sprite, Map.of()));
        projects.updatePlayerSetup(projectId, "alex", sword(sprite, 1, null));
        clips.deleteClip(roar.id(), "alex");
        clips.deleteClip(swing.id(), "alex");
    }

    @Test
    void anItemKeepsItsClip() {
        long sprite = tilesets.createTileset(projectId, "alex", new TilesetRequest(
                "Sprite", "data:image/png;base64,AA==", AssetType.CHARACTER, null, null, null, null, null, null, null, null)).id();
        AudioClipResponse fanfare = clip(projectId);
        String foreign = clip(otherProjectId).reference();
        assertThatIllegalArgumentException().isThrownBy(() -> projects.updatePlayerSetup(projectId, "alex", lamp(sprite, 0, Map.of("treasure", foreign))));

        var saved = projects.updatePlayerSetup(projectId, "alex", lamp(sprite, 0, Map.of("treasure", fanfare.reference())));
        assertThat(saved.equipment().items().getFirst().sounds()).containsExactly(Map.entry("treasure", fanfare.reference()));
        assertInUse(fanfare, "Item \"Lamp\"");
        projects.updatePlayerSetup(projectId, "alex", lamp(sprite, 1, null));
        clips.deleteClip(fanfare.id(), "alex");
    }

    @Test
    void aStateTransitionOfATileKeepsItsClip() {
        long sheet = tilesets.createTileset(projectId, "alex", new TilesetRequest(
                "Doors", "data:image/png;base64,AA==", AssetType.ENVIRONMENT, null, null, null, null, null, null, null, null)).id();
        tilesets.updateTilesetGroups(sheet, "alex", List.of(Map.of("id", "doors", "name", "Doors", "tiles", List.of())));
        AudioClipResponse creak = clip(projectId);
        String foreign = clip(otherProjectId).reference();
        assertThatIllegalArgumentException().isThrownBy(() -> tilesets.updateTilesetGroup(sheet, "doors", "alex", door(foreign)));
        assertThatIllegalArgumentException().isThrownBy(() -> tilesets.updateTilesetGroup(sheet, "doors", "alex", door(5)));

        tilesets.updateTilesetGroup(sheet, "doors", "alex", door(creak.reference()));
        assertInUse(creak, "A tile of \"Doors\"");
        tilesets.updateTilesetGroup(sheet, "doors", "alex", door("off"));
        clips.deleteClip(creak.id(), "alex");
    }

    private static TilesetGroupRequest door(Object sound) {
        Map<String, Object> transition = Map.of("id", "t", "fromStateId", "closed", "toStateId", "open", "sound", sound);
        return new TilesetGroupRequest("Doors", null, null, null, null, Map.of("tileOverrides", Map.of("1", Map.of("stateTransitions", List.of(transition)))));
    }

    private static PlayerSetupRequest lamp(long sprite, long revision, Map<String, String> sounds) {
        return new PlayerSetupRequest(player(sprite), new EquipmentData(revision, List.of(new EquipmentData.Item("lamp", "Lamp", null, null, null, sounds)), List.of()));
    }

    private static PlayerConfigRequest player(long sprite) {
        return new PlayerConfigRequest(sprite, 4, 0.15, 0.8, new CollisionBoxRequest(8, 8, 0, 0), null, null, null);
    }

    private void assertInUse(AudioClipResponse clip, String user) {
        assertThatExceptionOfType(ResponseStatusException.class)
                .isThrownBy(() -> clips.deleteClip(clip.id(), "alex"))
                .satisfies(exception -> assertThat(exception.getReason()).contains(user));
    }

    private static EnemyTypeRequest slime(long sprite, Map<String, String> sounds) {
        return new EnemyTypeRequest("Slime", sprite, new EnemyConfigRequest(2.0, new CollisionBoxRequest(8, 8, 0, 0),
                new EnemyMovementRequest(EnemyMovementType.STAND, null, null, null), 1, 1, List.of(), null, List.of(), sounds,
                Map.of("heart", 0, "rupee1", 0, "rupee5", 0, "rupee10", 0)));
    }

    private static PlayerSetupRequest sword(long sprite, long revision, Map<String, String> sounds) {
        var behavior = new EquipmentData.Behavior("directional_contact", "blade", 1, Map.of());
        return new PlayerSetupRequest(
                player(sprite),
                new EquipmentData(revision, List.of(), List.of(new EquipmentData.ActionSet("slash", "Slash", behavior, sounds))));
    }

    private static EventRequest soundEvent(Object clip) {
        return new EventRequest("sound", 0, 0, MapEventType.SOUND, null, Map.of("sound", Map.of("action", "music", "clip", clip)));
    }

    @Test
    void rejectsMusicOfOtherProjectsAndOwners() {
        String foreign = clip(otherProjectId).reference();
        long mapId = maps.createMap(projectId, "alex", new MapCreateRequest("Cave", 5, 4, null, null, null, null, null)).id();
        long groupId = groups.createMapGroup(projectId, "alex", new MapGroupRequest("World", "world", false, null, null)).id();
        assertThatIllegalArgumentException().isThrownBy(() -> maps.updateMapMusic(mapId, "alex", foreign));
        assertThatIllegalArgumentException().isThrownBy(() -> maps.updateMapFightMusic(mapId, "alex", foreign));
        assertThatIllegalArgumentException().isThrownBy(() -> groups.updateGroupMusic(groupId, "alex", foreign));
        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> maps.updateMapMusic(mapId, "eve", "off"));
        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> maps.updateMapFightMusic(mapId, "eve", "off"));
        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> groups.updateGroupMusic(groupId, "eve", "off"));
    }

    private AudioClipResponse clip(long project) {
        return clips.storeClip(project, "alex", AudioKind.EFFECT, new MockMultipartFile("file", "a.wav", "audio/wav", AudioFiles.wav()));
    }

    private Map<String, String> save(Map<String, String> sounds) {
        return projects.updateSounds(projectId, "alex", sounds).sounds();
    }

    private Map<String, String> reload() {
        return StoredProjects.find(projects, projectId, "alex").sounds();
    }
}
