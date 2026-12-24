package tessera.tile.backend.editor;

import tessera.tile.backend.assets.AssetStorageConfig;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import javax.imageio.ImageIO;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class TilesetImageStorage {

    private static final Logger log = LoggerFactory.getLogger(TilesetImageStorage.class);

    private final AssetStorageConfig assetStorageConfig;

    public TilesetImageStorage(AssetStorageConfig assetStorageConfig) {
        this.assetStorageConfig = assetStorageConfig;
    }

    public String createBlankImage(Long projectId, int width, int height) {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        return writeImage(projectId, "tileset-" + System.nanoTime() + ".png", image);
    }

    /**
     * Reads the image that an edit starts from. Fails if it cannot be read: a blank image in its place would erase
     * all other tiles of the sheet.
     */
    public BufferedImage read(String imageUrl) {
        return read(imageUrl, "tileset image");
    }

    public BufferedImage readSourceImage(String imageUrl) {
        return read(imageUrl, "source image");
    }

    private BufferedImage read(String imageUrl, String description) {
        Path path = pathForUrl(imageUrl);
        if (path != null && Files.isRegularFile(path)) {
            try {
                BufferedImage existing = ImageIO.read(path.toFile());
                if (existing != null) return ensureArgb(existing);
            } catch (IOException | RuntimeException exception) {
                throw unreadable(description, exception);
            }
        }
        throw unreadable(description, null);
    }

    public BufferedImage grow(BufferedImage source, int width, int height) {
        BufferedImage argbSource = ensureArgb(source);
        if (argbSource.getWidth() == width && argbSource.getHeight() == height) return argbSource;
        BufferedImage grown = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = grown.createGraphics();
        g.drawImage(argbSource, 0, 0, null);
        g.dispose();
        return grown;
    }

    public String writeImage(Long projectId, String fileName, BufferedImage image) {
        try {
            Path relative = Path.of("projects", String.valueOf(projectId), "tilesets", fileName);
            Path target = assetStorageConfig.ensureBasePath().resolve(relative).normalize();
            Files.createDirectories(target.getParent());
            ImageIO.write(image, "png", target.toFile());
            return "/assets/" + relative.toString().replace('\\', '/');
        } catch (IOException exception) {
            throw new IllegalStateException("Failed to write composed tileset image.", exception);
        }
    }

    /** The content decides about the file name, so writing the same image again changes nothing. */
    public String writeSourceImage(Long projectId, String sha256, byte[] bytes) {
        try {
            Path relative = Path.of("projects", String.valueOf(projectId), "sources", sha256 + ".png");
            Path target = assetStorageConfig.ensureBasePath().resolve(relative).normalize();
            Files.createDirectories(target.getParent());
            // Never visible half written, because another request can use the same file.
            Path temporary = Files.createTempFile(target.getParent(), "upload-", ".tmp");
            try {
                Files.write(temporary, bytes);
                Files.move(temporary, target, StandardCopyOption.REPLACE_EXISTING);
            } finally {
                Files.deleteIfExists(temporary);
            }
            return "/assets/" + relative.toString().replace('\\', '/');
        } catch (IOException exception) {
            throw new IllegalStateException("Failed to store the source image.", exception);
        }
    }

    /** Whether the image was composed for this project. Imported images and data URLs are not. */
    public boolean isComposedImage(Long projectId, String imageUrl) {
        Path path = pathForUrl(imageUrl);
        return path != null && path.getParent().equals(
                assetStorageConfig.ensureBasePath().resolve(Path.of("projects", String.valueOf(projectId), "tilesets")));
    }

    /** A file that cannot be deleted is only logged, because the change it belongs to is already committed. */
    public void delete(String imageUrl) {
        try {
            Files.deleteIfExists(pathForUrl(imageUrl));
        } catch (IOException | RuntimeException exception) {
            log.warn("Failed to remove the unused tileset image {}", imageUrl, exception);
        }
    }

    private static ResponseStatusException unreadable(String description, Exception cause) {
        return new ResponseStatusException(
                HttpStatus.CONFLICT, "The " + description + " could not be read. The tileset was not changed.", cause);
    }

    /** Returns null for images that are not stored here, such as data URLs. */
    private Path pathForUrl(String imageUrl) {
        if (imageUrl == null || !imageUrl.startsWith("/assets/")) return null;
        Path basePath = assetStorageConfig.ensureBasePath();
        Path path = basePath.resolve(imageUrl.substring("/assets/".length())).normalize();
        return path.startsWith(basePath) ? path : null;
    }

    private BufferedImage ensureArgb(BufferedImage source) {
        if (source.getType() == BufferedImage.TYPE_INT_ARGB) return source;
        BufferedImage converted = new BufferedImage(source.getWidth(), source.getHeight(), BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = converted.createGraphics();
        g.drawImage(source, 0, 0, null);
        g.dispose();
        return converted;
    }
}
