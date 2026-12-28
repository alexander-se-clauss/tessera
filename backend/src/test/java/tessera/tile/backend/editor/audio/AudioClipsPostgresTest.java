package tessera.tile.backend.editor.audio;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tessera.tile.backend.common.NotFoundException;
import tessera.tile.backend.editor.AssetAccessService;
import tessera.tile.backend.editor.ProjectService;
import tessera.tile.backend.editor.audio.AudioDtos.AudioClipResponse;
import tessera.tile.backend.editor.audio.AudioDtos.RenameAudioClipRequest;
import tessera.tile.backend.editor.model.AudioFormat;
import tessera.tile.backend.editor.model.AudioKind;

/** Stored music and effects of a project. Skipped when Docker is not available. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = {
        "app.jwt.secret=only-for-tests-only-for-tests-only-for-tests",
        "app.bootstrap.username=",
        "app.bootstrap.password="
})
class AudioClipsPostgresTest {
    @Container
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");
    @TempDir private static Path root;
    /** Names of settings by the reference that they use. */
    private static final Map<String, List<String>> USERS = new HashMap<>();

    @Autowired private AudioClipService clips;
    @Autowired private ProjectService projects;
    @Autowired private AssetAccessService access;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private TransactionTemplate transaction;

    private long projectId;

    @TestConfiguration
    static class Settings {
        @Bean
        AudioClipReferences testReferences() {
            return (projectId, reference) -> USERS.getOrDefault(reference, List.of());
        }
    }

    @DynamicPropertySource
    static void environment(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("asset.storage.base-path", () -> root.toString());
    }

    @BeforeEach
    void setUp() {
        USERS.clear();
        jdbc.update("TRUNCATE user_account CASCADE");
        long userId = insert("INSERT INTO user_account (username, password_hash, role) VALUES ('alex', '-', 'USER') RETURNING id");
        jdbc.update("INSERT INTO user_account (username, password_hash, role) VALUES ('eve', '-', 'USER')");
        projectId = insert("INSERT INTO project (owner_id, name) VALUES (?, 'Project') RETURNING id", userId);
    }

    @Test
    void storesASongAndAnEffect() throws IOException {
        AudioClipResponse song = store(AudioKind.MUSIC, "Village theme.mp3", AudioFiles.mp3(300, 3));
        AudioClipResponse effect = store(AudioKind.EFFECT, "key.WAV", AudioFiles.wav());

        assertThat(clips.listClips(projectId, "alex")).containsExactly(song, effect);
        assertThat(song.name()).isEqualTo("Village theme");
        assertThat(song.kind()).isEqualTo(AudioKind.MUSIC);
        assertThat(song.format()).isEqualTo(AudioFormat.MP3);
        assertThat(song.reference()).isEqualTo("custom:" + song.id());
        assertThat(song.audioUrl()).isEqualTo("/assets/projects/%d/audio/%s.mp3".formatted(projectId, song.id()));
        assertThat(effect.kind()).isEqualTo(AudioKind.EFFECT);
        assertThat(Files.readAllBytes(file(effect))).isEqualTo(AudioFiles.wav());
    }

    @Test
    void renamingKeepsTheReferenceAndTheFile() {
        AudioClipResponse clip = store(AudioKind.EFFECT, "key.wav", AudioFiles.wav());
        AudioClipResponse renamed = clips.renameClip(clip.id(), "alex", new RenameAudioClipRequest("  Small key "));

        assertThat(renamed.name()).isEqualTo("Small key");
        assertThat(renamed.reference()).isEqualTo(clip.reference());
        assertThat(renamed.audioUrl()).isEqualTo(clip.audioUrl());
        assertThat(clips.listClips(projectId, "alex")).containsExactly(renamed);
    }

    @Test
    void rejectsUnsupportedAndTooLargeFiles() {
        assertThatIllegalArgumentException()
                .isThrownBy(() -> store(AudioKind.EFFECT, "key.wav", AudioFiles.text("no sound")))
                .withMessageContaining("MP3, WAV");
        byte[] threeMegabytes = AudioFiles.wav(1, 1, 3 * 1024 * 512);
        assertThatIllegalArgumentException()
                .isThrownBy(() -> store(AudioKind.EFFECT, "long.wav", threeMegabytes))
                .withMessage("A sound effect must be at most 2 MB.");
        assertThat(clips.listClips(projectId, "alex")).isEmpty();
        assertThat(root.resolve("projects/" + projectId)).doesNotExist();

        assertThat(store(AudioKind.MUSIC, "long.wav", threeMegabytes).sizeBytes()).isEqualTo(threeMegabytes.length);
    }

    @Test
    void clipsAreOnlyForTheOwnerOfTheProject() {
        AudioClipResponse clip = store(AudioKind.EFFECT, "key.wav", AudioFiles.wav());

        assertThat(access.canRead(clip.audioUrl(), "alex")).isTrue();
        assertThat(access.canRead(clip.audioUrl(), "eve")).isFalse();
        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> clips.listClips(projectId, "eve"));
        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> clips.storeClip(
                projectId, "eve", AudioKind.EFFECT, new MockMultipartFile("file", AudioFiles.wav())));
        assertThatExceptionOfType(AccessDeniedException.class)
                .isThrownBy(() -> clips.renameClip(clip.id(), "eve", new RenameAudioClipRequest("Mine")));
        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> clips.deleteClip(clip.id(), "eve"));
        assertThat(clips.listClips(projectId, "alex")).containsExactly(clip);
    }

    @Test
    void aClipInUseCannotBeDeleted() {
        AudioClipResponse clip = store(AudioKind.MUSIC, "Village.wav", AudioFiles.wav());
        USERS.put(clip.reference(), List.of("Map group Village"));

        assertThatExceptionOfType(ResponseStatusException.class)
                .isThrownBy(() -> clips.deleteClip(clip.id(), "alex"))
                .satisfies(exception -> {
                    assertThat(exception.getStatusCode().value()).isEqualTo(409);
                    assertThat(exception.getReason()).contains("Village", "Map group Village");
                });
        assertThat(clips.listClips(projectId, "alex")).containsExactly(clip);
        assertThat(file(clip)).isRegularFile();
    }

    @Test
    void deletingAClipOrItsProjectRemovesTheFiles() {
        AudioClipResponse first = store(AudioKind.MUSIC, "a.wav", AudioFiles.wav());
        AudioClipResponse second = store(AudioKind.MUSIC, "b.wav", AudioFiles.wav());

        clips.deleteClip(first.id(), "alex");
        assertThat(file(first)).doesNotExist();
        assertThat(clips.listClips(projectId, "alex")).containsExactly(second);
        assertThatExceptionOfType(NotFoundException.class).isThrownBy(() -> clips.deleteClip(first.id(), "alex"));

        projects.deleteProject(projectId, "alex");
        assertThat(file(second)).doesNotExist();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM audio_clip", Integer.class)).isZero();
    }

    @Test
    void aRollbackKeepsFilesAndClipsTogether() {
        AudioClipResponse kept = store(AudioKind.MUSIC, "kept.wav", AudioFiles.wav());
        AudioClipResponse[] lost = new AudioClipResponse[1];
        transaction.executeWithoutResult(status -> {
            lost[0] = store(AudioKind.MUSIC, "lost.wav", AudioFiles.wav());
            clips.deleteClip(kept.id(), "alex");
            status.setRollbackOnly();
        });
        assertThat(file(lost[0])).doesNotExist();
        assertThat(file(kept)).isRegularFile();
        assertThat(clips.listClips(projectId, "alex")).containsExactly(kept);
    }

    private AudioClipResponse store(AudioKind kind, String name, byte[] bytes) {
        return clips.storeClip(projectId, "alex", kind, new MockMultipartFile("file", name, "application/octet-stream", bytes));
    }

    private static Path file(AudioClipResponse clip) {
        return root.resolve(clip.audioUrl().substring("/assets/".length()));
    }

    private long insert(String sql, Object... values) {
        return jdbc.queryForObject(sql, Long.class, values);
    }
}
