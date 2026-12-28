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
import tessera.tile.backend.editor.EditorDtos.EventRequest;
import tessera.tile.backend.editor.EditorDtos.MapCreateRequest;
import tessera.tile.backend.editor.EditorDtos.MapGroupRequest;
import tessera.tile.backend.editor.EditorDtos.MapGroupResponse;
import tessera.tile.backend.editor.EditorDtos.MapResponse;
import tessera.tile.backend.editor.EditorDtos.ProjectRequest;
import tessera.tile.backend.editor.MapEventService;
import tessera.tile.backend.editor.MapGroupService;
import tessera.tile.backend.editor.MapService;
import tessera.tile.backend.editor.ProjectService;
import tessera.tile.backend.editor.audio.AudioDtos.AudioClipResponse;
import tessera.tile.backend.editor.model.AudioKind;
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

        projects.updateProject(projectId, "alex", new ProjectRequest("Renamed", null, null, null, null));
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

    private static EventRequest soundEvent(Object clip) {
        return new EventRequest("sound", 0, 0, MapEventType.SOUND, null, Map.of("sound", Map.of("action", "music", "clip", clip)), null);
    }

    @Test
    void rejectsMusicOfOtherProjectsAndOwners() {
        String foreign = clip(otherProjectId).reference();
        long mapId = maps.createMap(projectId, "alex", new MapCreateRequest("Cave", 5, 4, null, null, null, null, null)).id();
        long groupId = groups.createMapGroup(projectId, "alex", new MapGroupRequest("World", "world", false, null, null)).id();
        assertThatIllegalArgumentException().isThrownBy(() -> maps.updateMapMusic(mapId, "alex", foreign));
        assertThatIllegalArgumentException().isThrownBy(() -> groups.updateGroupMusic(groupId, "alex", foreign));
        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> maps.updateMapMusic(mapId, "eve", "off"));
        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> groups.updateGroupMusic(groupId, "eve", "off"));
    }

    private AudioClipResponse clip(long project) {
        return clips.storeClip(project, "alex", AudioKind.EFFECT, new MockMultipartFile("file", "a.wav", "audio/wav", AudioFiles.wav()));
    }

    private Map<String, String> save(Map<String, String> sounds) {
        return projects.updateSounds(projectId, "alex", sounds).sounds();
    }

    private Map<String, String> reload() {
        return projects.getProject(projectId, "alex").sounds();
    }
}
