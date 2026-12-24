package tessera.tile.backend.editor;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executors;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import tessera.tile.backend.assets.AssetStorageConfig;
import tessera.tile.backend.assets.AssetStorageProperties;

class TilesetImageStorageTest {

    private static final int WRITERS = 8;
    private static final int WRITES = 250;

    @TempDir private Path root;

    @Test
    void theSameSourceImageCanBeWrittenAtTheSameTimeAndIsNeverMissing() throws Exception {
        var properties = new AssetStorageProperties();
        properties.setBasePath(root.toString());
        var storage = new TilesetImageStorage(new AssetStorageConfig(properties));
        byte[] bytes = {1, 2, 3};
        String url = storage.writeSourceImage(1L, "abc", bytes);
        Path file = root.resolve(url.substring("/assets/".length()));

        try (var executor = Executors.newFixedThreadPool(WRITERS)) {
            var writers = CompletableFuture.allOf(IntStream.range(0, WRITERS)
                    .mapToObj(writer -> CompletableFuture.runAsync(() -> {
                        for (int i = 0; i < WRITES; i += 1) storage.writeSourceImage(1L, "abc", bytes);
                    }, executor))
                    .toArray(CompletableFuture[]::new));
            int missing = 0;
            while (!writers.isDone()) {
                if (!Files.exists(file)) missing += 1;
            }
            writers.join();
            assertThat(missing).isZero();
        }

        assertThat(file).hasBinaryContent(bytes);
        try (var files = Files.list(file.getParent())) {
            assertThat(files).containsExactly(file);
        }
    }
}
