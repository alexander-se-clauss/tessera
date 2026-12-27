package tessera.tile.backend.editor;

import java.awt.image.BufferedImage;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import tessera.tile.backend.common.NotFoundException;
import tessera.tile.backend.editor.EditorDtos.SourceImageResponse;
import tessera.tile.backend.editor.model.SourceImageEntity;

/** Original images that tiles are cut from. They stay until their project is deleted, also when no tile uses them. */
@Service
public class SourceImageService {

    private static final int MAX_NAME_LENGTH = 255;

    private final SourceImageRepository sourceImageRepository;
    private final EditorAccessService editorAccessService;
    private final TilesetImageStorage tilesetImageStorage;

    public SourceImageService(
            SourceImageRepository sourceImageRepository,
            EditorAccessService editorAccessService,
            TilesetImageStorage tilesetImageStorage
    ) {
        this.sourceImageRepository = sourceImageRepository;
        this.editorAccessService = editorAccessService;
        this.tilesetImageStorage = tilesetImageStorage;
    }

    @Transactional(readOnly = true)
    public List<SourceImageResponse> listSourceImages(Long projectId, String username) {
        editorAccessService.requireOwnedProject(projectId, username);
        return sourceImageRepository.findByProjectIdOrderByCreatedAtDescIdDesc(projectId).stream()
                .map(SourceImageService::toResponse)
                .toList();
    }

    /** Returns the stored image if the project has the same file already. It keeps the name of the first upload. */
    @Transactional
    public SourceImageResponse storeSourceImage(Long projectId, String username, MultipartFile file) {
        editorAccessService.requireOwnedProject(projectId, username);
        byte[] bytes = readBytes(file);
        BufferedImage image = PngReader.read(bytes);
        String sha256 = sha256(bytes);
        // Written every time, which also repairs a missing file.
        String imageUrl = tilesetImageStorage.writeSourceImage(projectId, sha256, bytes);
        sourceImageRepository.insertIfAbsent(
                projectId, sha256, fileName(file), image.getWidth(), image.getHeight(), imageUrl);
        return sourceImageRepository.findByProjectIdAndSha256(projectId, sha256)
                .map(SourceImageService::toResponse)
                .orElseThrow();
    }

    /** Call this only for a project that the user owns. */
    public BufferedImage readImage(Long projectId, Long imageId) {
        SourceImageEntity image = sourceImageRepository.findByIdAndProjectId(imageId, projectId)
                .orElseThrow(() -> new NotFoundException("The source image was not found in this project."));
        return tilesetImageStorage.readSourceImage(image.getImageUrl());
    }

    private static String fileName(MultipartFile file) {
        String name = file.getOriginalFilename() == null ? "" : file.getOriginalFilename().trim();
        if (name.isEmpty()) return "image.png";
        return name.length() > MAX_NAME_LENGTH ? name.substring(0, MAX_NAME_LENGTH) : name;
    }

    private static byte[] readBytes(MultipartFile file) {
        try {
            return file.getBytes();
        } catch (IOException exception) {
            throw new UncheckedIOException("Failed to read the uploaded PNG file.", exception);
        }
    }

    private static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 hashing is not available.", exception);
        }
    }

    private static SourceImageResponse toResponse(SourceImageEntity image) {
        return new SourceImageResponse(
                image.getId(), image.getFileName(), image.getImageUrl(), image.getWidth(), image.getHeight());
    }
}
