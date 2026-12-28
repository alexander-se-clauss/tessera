package tessera.tile.backend.editor.audio;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import tessera.tile.backend.editor.model.AudioClipEntity;

public interface AudioClipRepository extends JpaRepository<AudioClipEntity, UUID> {

    List<AudioClipEntity> findByProjectIdOrderByCreatedAtAscIdAsc(Long projectId);
}
