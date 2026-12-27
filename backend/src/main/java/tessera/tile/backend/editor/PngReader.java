package tessera.tile.backend.editor;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import org.springframework.web.multipart.MultipartFile;

/** Decodes uploaded images. The content decides about the format, not the file name or the MIME type. */
public final class PngReader {
    private PngReader() {}

    public static BufferedImage read(MultipartFile file) {
        try {
            return read(file.getBytes());
        } catch (IOException exception) {
            throw new IllegalArgumentException("Could not read source PNG.", exception);
        }
    }

    static BufferedImage read(byte[] bytes) {
        try (ImageInputStream input = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
            var readers = ImageIO.getImageReaders(input);
            ImageReader reader = readers.hasNext() ? readers.next() : null;
            if (reader == null || !"png".equalsIgnoreCase(reader.getFormatName())) {
                throw new IllegalArgumentException("The uploaded file is not a valid PNG image.");
            }
            try {
                reader.setInput(input);
                return reader.read(0);
            } finally {
                reader.dispose();
            }
        } catch (IllegalArgumentException exception) {
            throw exception;
        } catch (IOException | RuntimeException exception) {
            // The decoder also throws unchecked exceptions for some damaged files.
            throw new IllegalArgumentException("The uploaded file is not a valid PNG image.", exception);
        }
    }
}
