package tessera.tile.backend.editor;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import tessera.tile.backend.editor.model.EnemyTypeEntity;

public interface EnemyTypeRepository extends JpaRepository<EnemyTypeEntity, UUID> {

    List<EnemyTypeEntity> findByProjectIdOrderByCreatedAtAsc(Long projectId);

    List<EnemyTypeEntity> findBySpriteId(Long spriteId);
}
