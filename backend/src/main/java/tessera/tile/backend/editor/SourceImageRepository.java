package tessera.tile.backend.editor;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import tessera.tile.backend.editor.model.SourceImageEntity;

public interface SourceImageRepository extends JpaRepository<SourceImageEntity, Long> {

    List<SourceImageEntity> findByProjectIdOrderByCreatedAtDescIdDesc(Long projectId);

    Optional<SourceImageEntity> findByProjectIdAndSha256(Long projectId, String sha256);

    Optional<SourceImageEntity> findByIdAndProjectId(Long id, Long projectId);

    /** The same file can be uploaded twice at the same time, so the database decides which one is first. */
    @Modifying
    @Query(nativeQuery = true, value = """
            INSERT INTO source_image (project_id, sha256, file_name, width, height, image_url)
            VALUES (:projectId, :sha256, :fileName, :width, :height, :imageUrl)
            ON CONFLICT (project_id, sha256) DO NOTHING
            """)
    void insertIfAbsent(Long projectId, String sha256, String fileName, int width, int height, String imageUrl);
}
