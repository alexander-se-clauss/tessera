package tessera.tile.backend.editor.audio;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import tessera.tile.backend.assets.AssetStorageConfig;
import tessera.tile.backend.editor.model.AudioFormat;

/** The files of the clips. They are deleted together with the other files of a project. */
@Component
class AudioStorage {

    private static final Logger log = LoggerFactory.getLogger(AudioStorage.class);

    private final AssetStorageConfig assetStorageConfig;

    AudioStorage(AssetStorageConfig assetStorageConfig) {
        this.assetStorageConfig = assetStorageConfig;
    }

    String write(Long projectId, UUID clipId, AudioFormat format, byte[] bytes) {
        String relative = "projects/%d/audio/%s.%s".formatted(projectId, clipId, format.value());
        Path target = assetStorageConfig.ensureBasePath().resolve(relative);
        try {
            Files.createDirectories(target.getParent());
            Files.write(target, bytes);
        } catch (IOException exception) {
            delete("/assets/" + relative);
            throw new IllegalStateException("Failed to store the audio file.", exception);
        }
        return "/assets/" + relative;
    }

    /** A file that cannot be deleted is only logged, because its clip does not exist anymore. */
    void delete(String audioUrl) {
        try {
            Files.deleteIfExists(assetStorageConfig.ensureBasePath().resolve(audioUrl.substring("/assets/".length())));
        } catch (IOException | RuntimeException exception) {
            log.warn("Failed to remove the unused audio file {}", audioUrl, exception);
        }
    }
}
