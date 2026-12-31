package tessera.tile.backend.editor;

import tessera.tile.backend.editor.model.TilesetEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TilesetRepository extends JpaRepository<TilesetEntity, Long> {

    List<TilesetEntity> findByProjectIdOrderByUpdatedAtDesc(Long projectId);

    boolean existsByImageUrl(String imageUrl);
}
